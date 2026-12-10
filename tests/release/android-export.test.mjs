import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  buildDay,
  buildName,
  exportBuild,
  finalizeBuildFile,
} from '../../scripts/android/export-android-build.mjs';

function withExportFiles(check) {
  const folder = mkdtempSync(join(tmpdir(), 'tripprint-finalize-'));
  const target = join(folder, 'build.aab');
  const partial = target + '.partial';
  writeFileSync(partial, 'signed bundle fixture');
  try {
    check({ target, partial });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
  test(`최종 파일명 변경 중 일시적인 ${code} 오류는 재시도한다`, () => {
    withExportFiles(({ target, partial }) => {
      let attempts = 0;
      const delays = [];
      const result = finalizeBuildFile(partial, target, {
        rename: (source, destination) => {
          assert.equal(source, partial);
          assert.equal(destination, target);
          attempts += 1;
          if (attempts < 3) throw Object.assign(new Error('locked'), { code });
        },
        wait: (delay) => delays.push(delay),
      });
      assert.equal(result, target);
      assert.equal(attempts, 3);
      assert.deepEqual(delays, [100, 200]);
    });
  });
}

test('잠금이 풀리지 않으면 제한된 재시도 후 임시 파일과 원인을 보존한다', () => {
  withExportFiles(({ target, partial }) => {
    let attempts = 0;
    const delays = [];
    assert.throws(
      () =>
        finalizeBuildFile(partial, target, {
          rename: () => {
            attempts += 1;
            throw Object.assign(new Error('locked'), { code: 'EPERM' });
          },
          wait: (delay) => delays.push(delay),
        }),
      (error) => {
        assert.equal(error.cause.code, 'EPERM');
        assert.ok(error.message.includes(partial));
        assert.ok(error.message.includes(target));
        return true;
      },
    );
    assert.equal(attempts, 7);
    assert.equal(
      delays.reduce((total, delay) => total + delay, 0),
      5100,
    );
    assert.equal(readFileSync(partial, 'utf8'), 'signed bundle fixture');
  });
});

test('잠금과 무관한 파일 오류는 재시도하지 않는다', () => {
  withExportFiles(({ target, partial }) => {
    assert.throws(
      () =>
        finalizeBuildFile(partial, target, {
          rename: () => {
            throw Object.assign(new Error('disk error'), { code: 'EIO' });
          },
          wait: () => assert.fail('잠금 외 오류를 기다리면 안 됩니다.'),
        }),
      (error) => error.cause.code === 'EIO',
    );
    assert.equal(readFileSync(partial, 'utf8'), 'signed bundle fixture');
  });
});

test('재시도 중 생긴 기존 파일을 덮어쓰지 않는다', () => {
  withExportFiles(({ target, partial }) => {
    let attempts = 0;
    assert.throws(
      () =>
        finalizeBuildFile(partial, target, {
          rename: () => {
            attempts += 1;
            throw Object.assign(new Error('locked'), { code: 'EPERM' });
          },
          wait: () => writeFileSync(target, 'existing bundle'),
        }),
      /덮어쓸/,
    );
    assert.equal(attempts, 1);
    assert.equal(readFileSync(target, 'utf8'), 'existing bundle');
    assert.equal(readFileSync(partial, 'utf8'), 'signed bundle fixture');
  });
});

// 한국 자정에는 UTC 날짜와 달라도 한국 날짜를 사용한다.
test('Android 산출물 날짜는 한국 시간 기준이다', () => {
  assert.equal(buildDay(new Date('2026-10-11T15:01:00Z')), '261012');
});

// APK와 AAB는 같은 실행 번호를 공유한다.
test('같은 실행은 같은 번호를 사용한다', () => {
  assert.equal(
    buildName(
      'TripPrint',
      '261012',
      'run',
      { run: 'TripPrint_261012_Ver07' },
      [],
    ),
    'TripPrint_261012_Ver07',
  );
});

// 두 확장자 중 하나라도 있으면 다음 번호를 사용한다.
test('기존 APK와 AAB의 파일명을 덮어쓰지 않는다', () => {
  assert.equal(
    buildName('TripPrint', '261012', 'new', {}, [
      'TripPrint_261012_Ver00.aab',
      'TripPrint_261012_Ver01.apk',
    ]),
    'TripPrint_261012_Ver02',
  );
});

// 제한된 파일명 범위를 넘어가면 기존 파일을 보호한다.
test('Ver99까지 사용하면 덮어쓰기 없이 중단한다', () => {
  assert.throws(
    () =>
      buildName(
        'TripPrint',
        '261012',
        'new',
        {},
        Array.from(
          { length: 100 },
          (_, n) => `TripPrint_261012_Ver${String(n).padStart(2, '0')}.apk`,
        ),
      ),
    /모두 사용/,
  );
});

// 실제 임시 산출물을 복사하고 같은 실행의 두 확장자 및 재빌드 번호를 검사한다.
test('APK·AAB 복사와 새 빌드 번호 예약이 실제 파일에서 동작한다', async () => {
  const { mkdtempSync, readFileSync, writeFileSync, rmSync } =
    await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, basename } = await import('node:path');
  const { exportBuild } =
    await import('../../scripts/android/export-android-build.mjs');
  const folder = mkdtempSync(join(tmpdir(), 'tripprint-export-'));
  try {
    writeFileSync(join(folder, 'app.apk'), 'apk fixture');
    writeFileSync(join(folder, 'app.aab'), 'aab fixture');
    const apk = exportBuild(
      join(folder, 'app.apk'),
      'run-release',
      join(folder, 'output'),
    );
    const aab = exportBuild(
      join(folder, 'app.aab'),
      'run-release',
      join(folder, 'output'),
    );
    assert.equal(
      basename(apk).replace('.apk', ''),
      basename(aab).replace('.aab', ''),
    );
    assert.equal(readFileSync(apk, 'utf8'), 'apk fixture');
    assert.match(
      exportBuild(
        join(folder, 'app.apk'),
        'next-release',
        join(folder, 'output'),
      ),
      /Ver01.apk$/,
    );
    assert.throws(
      () =>
        exportBuild(
          join(folder, 'app.apk'),
          'run-release',
          join(folder, 'output'),
        ),
      /덮어쓸/,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
// 파일을 정리해도 예약했던 번호를 새 빌드에 다시 쓰지 않는다.
test('삭제된 산출물의 빌드 번호도 다시 사용하지 않는다', () => {
  assert.equal(
    buildName(
      'TripPrint',
      '261012',
      'new',
      { old: 'TripPrint_261012_Ver00' },
      [],
    ),
    'TripPrint_261012_Ver01',
  );
});

test('새 빌드가 이전 APK·AAB를 빌드 날짜에 보관하고 검수 자료를 남긴다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tripprint-archive-'));
  try {
    const output = join(folder, 'output');
    const apk = join(folder, 'app.apk');
    const aab = join(folder, 'app.aab');
    const qaDirectory = join(folder, 'results');
    const mapping = join(folder, 'mapping.txt');
    mkdirSync(qaDirectory);
    mkdirSync(join(qaDirectory, 'screens'));
    writeFileSync(join(qaDirectory, 'screens', 'result.txt'), 'test evidence');
    writeFileSync(mapping, 'mapping fixture');
    writeFileSync(apk, 'first apk');
    writeFileSync(aab, 'first bundle');
    const first = {
      now: new Date('2026-12-09T10:00:00Z'),
      qaDirectory,
      mapping,
    };
    const second = {
      now: new Date('2026-12-10T10:00:00Z'),
      variant: 'release',
    };
    exportBuild(apk, 'first', output, 'TripPrint', first);
    exportBuild(aab, 'first', output, 'TripPrint', first);
    writeFileSync(apk, 'new apk');
    writeFileSync(aab, 'new bundle');
    exportBuild(apk, 'second', output, 'TripPrint', second);
    exportBuild(aab, 'second', output, 'TripPrint', second);

    assert.deepEqual(
      readdirSync(output)
        .filter((file) => /\.(apk|aab)$/.test(file))
        .sort(),
      ['TripPrint_261210_Ver00.aab', 'TripPrint_261210_Ver00.apk'],
    );
    const previous = join(output, '이전-빌드', '2026-12-09');
    assert.equal(
      readFileSync(join(previous, 'TripPrint_261209_Ver00.apk'), 'utf8'),
      'first apk',
    );
    assert.equal(
      readFileSync(join(previous, 'TripPrint_261209_Ver00.aab'), 'utf8'),
      'first bundle',
    );
    const review = join(output, '검수', '2026-12-09', 'TripPrint_261209_Ver00');
    assert.equal(
      readFileSync(join(review, 'mapping.txt'), 'utf8'),
      'mapping fixture',
    );
    assert.equal(
      readFileSync(join(review, '첨부', 'screens', 'result.txt'), 'utf8'),
      'test evidence',
    );
    const stats = JSON.parse(readFileSync(join(review, 'build.json'), 'utf8'));
    assert.equal(stats.files.apk.bytes, 9);
    assert.match(stats.files.aab.sha256, /^[a-f0-9]{64}$/);
    assert.match(
      readFileSync(join(review, 'SHA256.txt'), 'utf8'),
      /TripPrint_261209_Ver00\.aab/,
    );
    const latest = readFileSync(join(output, '최신-빌드.md'), 'utf8');
    assert.match(latest, /TripPrint_261210_Ver00\.apk/);
    assert.match(
      latest,
      /검수\/2026-12-10\/TripPrint_261210_Ver00\/build\.json/,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('더 오래된 실행에서 늦게 완성된 AAB는 원래 APK 쪽에 보관한다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tripprint-late-bundle-'));
  try {
    const output = join(folder, 'output');
    const apk = join(folder, 'app.apk');
    const aab = join(folder, 'app.aab');
    writeFileSync(apk, 'apk fixture');
    writeFileSync(aab, 'bundle fixture');
    const options = { now: new Date('2026-12-10T10:00:00Z') };
    exportBuild(apk, 'first', output, 'TripPrint', options);
    const latest = exportBuild(apk, 'second', output, 'TripPrint', options);
    const imported = exportBuild(aab, 'first', output, 'TripPrint', options);
    assert.equal(
      imported,
      join(output, '이전-빌드', '2026-12-10', 'TripPrint_261210_Ver00.aab'),
    );
    assert.ok(
      existsSync(
        join(output, '이전-빌드', '2026-12-10', 'TripPrint_261210_Ver00.apk'),
      ),
    );
    assert.ok(existsSync(latest));
    assert.ok(!existsSync(join(output, 'TripPrint_261210_Ver00.aab')));
    assert.match(
      readFileSync(join(output, '최신-빌드.md'), 'utf8'),
      /TripPrint_261210_Ver01\.apk/,
    );
    assert.throws(
      () => exportBuild(aab, 'first', output, 'TripPrint', options),
      /덮어쓸/,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
