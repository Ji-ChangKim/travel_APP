import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { androidBuildOutput, repositoryPath } from '../shared/repository-paths.cjs';
import { buildDate, outputDirectory, recordBuildEvidence, updateLatestBuild } from './android-build-evidence.mjs';

export function buildDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .replaceAll('-', '');
}

// 같은 Gradle 실행은 같은 번호를 쓰고 기존 파일명은 다시 사용하지 않는다.
export function buildName(app, day, id, index, filenames) {
  return (
    (Object.hasOwn(index, id) ? index[id] : undefined) ||
    nextName(app, day, [
      ...filenames,
      ...Object.values(index).map((name) => name + '.reserved'),
    ])
  );
}

// 날짜별 빈 번호를 찾아 Ver99 이후에는 기존 파일을 보호한다.
function nextName(app, day, filenames) {
  return (
    Array.from(
      { length: 100 },
      (_, number) => `${app}_${day}_Ver${String(number).padStart(2, '0')}`,
    ).find((name) => !filenames.some((file) => file.startsWith(`${name}.`))) ||
    exhausted()
  );
}

function exhausted() {
  throw new Error('오늘의 빌드 번호 Ver00~Ver99를 모두 사용했습니다.');
}

// 여러 Android 빌드가 동시에 번호를 예약하지 못하게 잠금을 잡는다.
function acquireLock(path) {
  return retryLock(path, Date.now() + 10000);
}

// 짧은 복사 작업만 기다리고 오래된 잠금은 자동 삭제하지 않는다.
function retryLock(path, deadline) {
  try {
    return mkdirSync(path);
  } catch (error) {
    if (error.code !== 'EEXIST' || Date.now() >= deadline) throw error;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    return retryLock(path, deadline);
  }
}

function waitForFile(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

export function finalizeBuildFile(
  partial,
  target,
  { rename = renameSync, wait = waitForFile } = {},
) {
  // Windows의 일시적인 파일 잠금만 기다리며, 실패한 원본과 임시 파일은 보존한다.
  const retryDelays = [100, 200, 400, 800, 1600, 2000];
  for (let attempt = 0; ; attempt += 1) {
    if (existsSync(target))
      throw new Error(
        `기존 빌드 파일을 덮어쓸 수 없습니다: ${basename(target)}`,
      );
    try {
      rename(partial, target);
      return target;
    } catch (error) {
      if (
        ['EPERM', 'EACCES', 'EBUSY'].includes(error.code) &&
        attempt < retryDelays.length
      ) {
        wait(retryDelays[attempt]);
        continue;
      }
      throw new Error(
        `빌드 파일의 최종 이름을 변경하지 못했습니다 (${error.code ?? error.message}). ` +
          `임시 파일: ${partial}. 저장 대상: ${target}. ` +
          '폴더 쓰기 권한과 파일 잠금을 확인해 주세요. 임시 파일은 삭제하지 않았습니다.',
        { cause: error },
      );
    }
  }
}

// 산출물을 준비한 뒤 이름 예약·복사·보관을 같은 잠금 안에서 실행한다.
export function exportBuild(
  source,
  id,
  output = androidBuildOutput(),
  app = 'TripPrint',
  options = {},
) {
  const extension = extname(source);
  if (!existsSync(source) || !extensions.includes(extension))
    throw new Error('완성된 APK 또는 AAB 파일이 필요합니다.');
  if (!id || !/^[a-zA-Z0-9-]+$/.test(app))
    throw new Error('빌드 이름과 실행 ID를 확인해 주세요.');
  mkdirSync(output, { recursive: true });
  const lock = join(output, '.tripprint-export-lock');
  acquireLock(lock);
  try {
    return exportLocked(source, id, output, app, options);
  } finally {
    rmdirSync(lock);
  }
}

const extensions = ['.apk', '.aab'];
const archiveName = '이전-빌드';

function hasEntry(path) {
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}

function archiveDay(output, name) {
  const date = buildDate(name);
  // 이전에 수동으로 보관한 월별 파일에 나중에 생성된 짝을 붙일 수 있다.
  const month = date.slice(0, 7);
  return extensions.some((ext) =>
    hasEntry(join(output, archiveName, month, name + ext)),
  )
    ? month
    : date;
}

function archivePath(output, name, filename) {
  const archive = outputDirectory(output, archiveName);
  return join(outputDirectory(archive, archiveDay(output, name)), filename);
}

function assertNewFile(path) {
  if (hasEntry(path))
    throw new Error(`기존 빌드 파일을 덮어쓸 수 없습니다: ${basename(path)}`);
}

function exportLocked(source, id, output, app, options) {
  const indexPath = join(output, '.tripprint-build-index.json');
  const index = existsSync(indexPath)
    ? JSON.parse(readFileSync(indexPath, 'utf8'))
    : {};
  const entries = readdirSync(output, { withFileTypes: true });
  const name = buildName(app, buildDay(options.now), id, index, entries.map((entry) => entry.name));
  const pattern = new RegExp(`^${app}_\\d{6}_Ver\\d{2}$`);
  if (!pattern.test(name)) throw new Error('빌드 번호 인덱스의 이름이 올바르지 않습니다.');

  const known = new Set(Object.values(index));
  const builds = entries
    .filter((entry) => entry.isFile() && extensions.includes(extname(entry.name)))
    .map((entry) => ({ filename: entry.name, name: basename(entry.name, extname(entry.name)) }))
    .filter((entry) => known.has(entry.name) && pattern.test(entry.name));
  const existingArchive = join(output, archiveName, archiveDay(output, name));
  const archived = extensions.some((ext) => hasEntry(join(existingArchive, name + ext)));
  const candidates = builds.filter((build) => !archived || build.name !== name).map((build) => build.name);
  if (!archived) candidates.push(name);
  const latest = candidates.sort().at(-1);
  const filename = name + extname(source);
  assertNewFile(join(output, filename));
  assertNewFile(join(existingArchive, filename));
  const target = latest === name ? join(output, filename) : archivePath(output, name, filename);
  const moves = builds.filter((build) => build.name !== latest).map((build) => {
    const destination = archivePath(output, build.name, build.filename);
    assertNewFile(destination);
    return { source: join(output, build.filename), destination };
  });

  // 번호를 먼저 예약해 중단된 실행의 번호도 다시 사용하지 않는다.
  const indexPartial = indexPath + '.partial';
  writeFileSync(indexPartial, JSON.stringify({ ...index, [id]: name }, null, 2) + '\n');
  renameSync(indexPartial, indexPath);
  const partial = target + '.partial';
  copyFileSync(source, partial);
  recordBuildEvidence(output, name, partial, filename, options);
  finalizeBuildFile(partial, target);
  if (latest) {
    const filenames = builds.filter((build) => build.name === latest).map((build) => build.filename);
    if (latest === name) filenames.push(filename);
    updateLatestBuild(output, latest, filenames.sort());
  }
  for (const move of moves) finalizeBuildFile(move.source, move.destination);
  return target;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [, , source, id, variant, versionName, versionCode, mapping] = process.argv;
  const qaDirectory = process.env.TRIPPRINT_BUILD_QA_DIR;
  console.log(exportBuild(resolve(source), id, undefined, undefined, {
    variant,
    versionName,
    versionCode,
    mapping: mapping || undefined,
    qaDirectory: qaDirectory ? repositoryPath(qaDirectory) : undefined,
  }));
}
