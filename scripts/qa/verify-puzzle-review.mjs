import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from '@playwright/test';
import repositoryPaths from '../shared/repository-paths.cjs';
import { loadTransitDesignTokens } from '../shared/transit-design-tokens.mjs';

const { repositoryPath, repositoryRoot } = repositoryPaths;
const output = repositoryPath('outputs/puzzle-review');
const { resolved: tokens } = loadTransitDesignTokens();
const dbHash = () =>
  createHash('sha256')
    .update(readFileSync(`${output}/review.sqlite`))
    .digest('hex');
const originalDbHash = dbHash();
const allowed = new Set(
  [
    `${output}/index.html`,
    repositoryPath(tokens.primitive.font.regularAsset),
    repositoryPath(tokens.primitive.font.boldAsset),
    ...Object.values(tokens.component.googleSignIn.fontAssets).map((path) =>
      repositoryPath(path),
    ),
    repositoryPath(
      'apps/mobile/assets/brand/tripprint-v1/tripprint-wordmark-en.png',
    ),
    repositoryPath('apps/mobile/assets/brand/tripprint-v1/Google_G.png'),
    repositoryPath(
      'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
    ),
  ].map((path) => resolve(path)),
);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.png': 'image/png',
};
const server = createServer((request, response) => {
  try {
    const file = resolve(
      repositoryRoot,
      `.${decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname)}`,
    );
    // 화면과 승인된 자산만 제공한다. SQLite 원본·다른 프로젝트 파일은 브라우저에 제공하지 않는다.
    if (!allowed.has(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime[extname(file)] });
    response.end(readFileSync(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const scenarios = [];
const failures = [];
const check = (value, message) => {
  if (!value) failures.push(message);
};
let browser;

async function measure(page) {
  return page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    small: [
      ...document.querySelectorAll(
        'button,select,input:not([type=checkbox]),.check-row,.import-card',
      ),
    ]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && (b.width < 47.5 || b.height < 47.5);
      })
      .map((e) => e.id || e.textContent.trim().slice(0, 50)),
    clipped: [
      ...document.querySelectorAll(
        '.phone h2,.phone h3,.phone p,.phone button,.input-display',
      ),
    ]
      .filter(
        (e) =>
          e.getBoundingClientRect().width > 0 &&
          (e.scrollWidth > e.clientWidth + 2 ||
            e.scrollHeight > e.clientHeight + 2),
      )
      .map((e) => e.textContent.trim().slice(0, 80)),
    fonts:
      document.fonts.check('400 16px TransitPretendard') &&
      document.fonts.check('700 16px TransitPretendard') &&
      document.fonts.check('16px TransitIcons'),
    images: [...document.querySelectorAll('img')].every(
      (e) => e.complete && e.naturalWidth > 0,
    ),
  }));
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`JS: ${e.message}`));
  page.on('request', (r) =>
    check(r.url().startsWith(origin), `외부 요청: ${r.url()}`),
  );
  await page.goto(`${origin}/outputs/puzzle-review/index.html`);
  await page.evaluate(() => document.fonts.ready);
  const ids = await page
    .locator('.screen-card')
    .evaluateAll((cards) => cards.map((c) => c.dataset.screen));
  check(ids.length === 27, '27개 화면 구성');
  for (const locale of ['ko', 'ja', 'en']) {
    await page.locator('#locale').selectOption(locale);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `${output}/journey-${locale}.png`,
      fullPage: true,
    });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['light', 'dark']) {
        if ((await page.locator('html').getAttribute('data-theme')) !== theme)
          await page.locator('#theme').click();
        for (const scale of ['1', '2']) {
          await page.locator('#scale').selectOption(scale);
          for (const id of ids) {
            await page.locator('#view').selectOption(id);
            const layout = await measure(page);
            const name = `${id}-${locale}-${theme}-${width}-${Number(scale) * 100}`;
            check(!layout.overflow, `${name}: 가로 넘침`);
            check(
              !layout.small.length,
              `${name}: 작은 조작 ${layout.small.join('/')}`,
            );
            check(
              !layout.clipped.length,
              `${name}: 잘림 ${layout.clipped.join('/')}`,
            );
            check(layout.fonts && layout.images, `${name}: 자산`);
            if (width === 390 && theme === 'light' && scale === '1')
              await page
                .locator(`[data-screen="${id}"]`)
                .screenshot({ path: `${output}/${id}-${locale}.png` });
            if (
              width === 320 &&
              theme === 'dark' &&
              scale === '2' &&
              ['login', 'editor', 'account'].includes(id)
            )
              await page
                .locator(`[data-screen="${id}"]`)
                .screenshot({ path: `${output}/${name}.png` });
            scenarios.push({ id: name, ...layout });
          }
        }
      }
    }
    check(
      (await page.locator('[data-screen=login]').textContent()).includes(
        {
          ko: 'Google로 계속하기',
          ja: 'Google で続行',
          en: 'Continue with Google',
        }[locale],
      ),
      `${locale}: Google 문구`,
    );
    check(
      !/Apple/.test(await page.locator('#screens').textContent()),
      `${locale}: Apple 로그인 제거`,
    );
    await page.locator('#scale').selectOption('1');
    await page.locator('#view').selectOption('all');
    await page.setViewportSize({ width: 1280, height: 900 });
    if ((await page.locator('html').getAttribute('data-theme')) !== 'light')
      await page.locator('#theme').click();
  }
  await page.locator('#view').selectOption('create');
  await page.locator('#view').selectOption('manual-place');
  await page.locator('[data-field=placeName]').fill('직접 적은 장소');
  await page.locator('#locale').selectOption('ja');
  check(
    (await page.locator('[data-field=placeName]').inputValue()) ===
      '직접 적은 장소',
    '직접 입력 장소의 언어 전환 보존',
  );
  await page.locator('#view').selectOption('import');
  await page.locator('#trip-import').uncheck();
  await page.locator('#locale').selectOption('en');
  check(
    !(await page.locator('#trip-import').isChecked()),
    '언어 변경 시 이전 선택 유지',
  );
  await page.locator('#view').selectOption('consent');
  await page.locator('#required-consent').check();
  await page.locator('#locale').selectOption('ko');
  check(
    await page.locator('#required-consent').isChecked(),
    '언어 변경 시 필수 선택 상태 유지',
  );
  await page.locator('#view').selectOption('create');
  await page.locator('#draft-title').fill('내가 직접 쓴 여행 이름');
  await page.locator('#locale').selectOption('ja');
  check(
    (await page.locator('#draft-title').inputValue()) ===
      '내가 직접 쓴 여행 이름',
    '언어 변경 시 입력 유지',
  );
  await page.locator('#view').selectOption('editor');
  check(
    (await page
      .locator('[data-screen=editor] .db-value')
      .first()
      .textContent()) === '서울, 취향을 걷다',
    'DB 사용자 제목 자동 번역 금지',
  );
  await page.locator('[data-screen=editor] [data-day="1"]').click();
  await page.locator('#locale').selectOption('en');
  check(
    (await page
      .locator('[data-screen=editor] [data-day="1"]')
      .getAttribute('aria-pressed')) === 'true',
    '언어 변경 시 DAY 유지',
  );
  await page.locator('#view').selectOption('shared');
  check(
    (await page.locator('[data-screen=shared] .shared-day').count()) === 2,
    '공유 DAY별 구분',
  );
  check(
    (await page
      .locator('[data-screen=shared] .shared-day')
      .first()
      .locator('.place-row')
      .count()) === 3,
    '공유 DAY 1 방문 소속',
  );
  check(
    (await page
      .locator('[data-screen=shared] .shared-day')
      .last()
      .locator('.place-row')
      .count()) === 0,
    '공유 DAY 2 빈 상태',
  );
  check(
    (await page.locator('[data-screen=shared] [data-intent]').count()) === 1,
    '공유는 뒤로 외에 편집·저장·복사 행동 없음',
  );
  await page.locator('#view').selectOption('login');
  check(
    (await page.locator('[data-screen=login] .btn.google img').count()) === 1,
    '공식 Google G 자산',
  );
  for (const mode of ['guest', 'google']) {
    await page.locator('#auth').selectOption(mode);
    await page.locator('#view').selectOption('import');
    check(
      await page
        .locator('[data-screen=import] [data-intent=importSelected]')
        .isDisabled(),
      `${mode}: 실제 목적 계정 확인 전 이전 실행 차단`,
    );
    check(
      (await page.locator('[data-screen=import]').textContent()).includes(
        'Confirm the destination account',
      ),
      `${mode}: 대상 계정 확인 영역`,
    );
    if (mode === 'guest')
      check(
        (await page.locator('[data-screen=import] .btn.google').count()) === 1,
        '게스트 이전은 Google 진입 선행',
      );
    if (mode === 'google') {
      await page.locator('[data-screen=import]').screenshot({
        path: `${output}/import-google-en.png`,
      });
      await page.locator('#view').selectOption('account');
      check(
        (await page.locator('[data-screen=account]').textContent()).includes(
          'Trips are saved to your TripPrint account',
        ),
        'Google 계정 보관 문구',
      );
      check(
        !(await page.locator('[data-screen=account]').textContent()).includes(
          'Sign in with Google to use your trips',
        ),
        '로그인한 계정에 재로그인 안내하지 않음',
      );
      await page.locator('[data-screen=account]').screenshot({
        path: `${output}/account-google-en.png`,
      });
    }
    await page.locator('#view').selectOption('save-conflict');
    check(
      (await page
        .locator('[data-screen=save-conflict] [data-intent=reload]')
        .count()) === (mode === 'google' ? 1 : 0),
      `${mode}: 다른 기기 충돌은 서버 계정에만 표시`,
    );
    if (mode === 'google')
      await page.locator('[data-screen=save-conflict]').screenshot({
        path: `${output}/save-conflict-google-en.png`,
      });
    await page.locator('#view').selectOption('save');
    for (const result of ['success', 'unknown', 'failure']) {
      await page.locator('#save-state').selectOption(result);
      const message = await page.locator('#save-message').textContent();
      if (mode === 'guest' && result !== 'success')
        check(
          !(await page.locator('[data-screen=save]').textContent()).includes(
            'Check your connection',
          ),
          '로컬 저장 오류를 네트워크 오류로 단정하지 않음',
        );
      if (result === 'unknown')
        check(
          (await page
            .locator('[data-screen=save] [data-intent=checkSave]')
            .count()) === 1,
          '결과 미확인은 동일 저장 결과 확인',
        );
      check(
        result === 'success'
          ? message.includes(mode === 'guest' ? 'device' : 'account')
          : !message.startsWith('Saved'),
        `${mode}/${result}: 저장 상태 구분`,
      );
    }
  }
  for (const state of ['empty', 'error']) {
    await page.locator('#data-state').selectOption(state);
    for (const id of [
      'trips',
      'search',
      'detail',
      'map',
      'shared',
      'date-select',
      'target-select',
      'visit-edit',
      'delete-trip',
      'save-conflict',
    ]) {
      await page.locator('#view').selectOption(id);
      const layout = await measure(page);
      check(!layout.overflow && !layout.clipped.length, `${id}/${state}: 배치`);
      if (state === 'error')
        check(
          (await page.locator(`[data-screen=${id}]`).textContent()).includes(
            'Content couldn’t be loaded',
          ),
          `${id}: 오류를 빈 상태로 바꾸지 않음`,
        );
    }
  }
  await context.close();
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
check(dbHash() === originalDbHash, '시안 조작이 SQLite 검수 원본을 변경함');
const iconRoot = `${output}/app-icons/ios/AppIcon.appiconset`;
const iconManifest = JSON.parse(
  readFileSync(`${iconRoot}/Contents.json`, 'utf8'),
);
for (const item of iconManifest.images) {
  if (!item.filename) continue;
  const png = readFileSync(`${iconRoot}/${item.filename}`);
  const expected =
    Number(item.size.split('x')[0]) * Number(item.scale.replace('x', ''));
  check(
    png.readUInt32BE(16) === expected && png.readUInt32BE(20) === expected,
    `설치 아이콘 크기: ${item.filename}`,
  );
}
check(
  readdirSync(`${output}/app-icons/android`).length > 0,
  'Android 아이콘 출력',
);
writeFileSync(
  `${output}/verification.json`,
  `${JSON.stringify({ revision: tokens.revision, environment: 'Windows Chrome headless / local isolated SQLite export / no external requests', scenarios, failures, dbUnchanged: dbHash() === originalDbHash, iconEntries: iconManifest.images.length, limits: 'HTML 시안·DB조회 스냅샷·아이콘 규격 검수. 실제 앱·Google 인증·기기 SQLite 저장·서버 이전·약관 동의·지도 SDK·운영DB 검증 아님.' }, null, 2)}\n`,
);
process.stdout.write(
  `Puzzle UI: ${scenarios.length}개 조건, 오류 ${failures.length}개\n`,
);
for (const failure of failures) process.stderr.write(`${failure}\n`);
if (failures.length) process.exitCode = 1;
