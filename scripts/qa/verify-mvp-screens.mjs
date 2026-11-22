import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import repositoryPaths from '../shared/repository-paths.cjs';
import { loadTransitDesignTokens } from '../shared/transit-design-tokens.mjs';

const { repositoryRoot, repositoryPath } = repositoryPaths;
const { resolved: tokens } = loadTransitDesignTokens();
const output = repositoryPath('outputs/mvp-screens');
const allowed = new Set([
  repositoryPath('outputs/mvp-screens/index.html'),
  repositoryPath(tokens.primitive.font.regularAsset),
  repositoryPath(tokens.primitive.font.boldAsset),
  repositoryPath('apps/mobile/assets/destinations/osaka.jpg'),
  repositoryPath(
    'apps/mobile/assets/brand/tripprint-v1/tripprint-wordmark-en.png',
  ),
  repositoryPath(
    'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
  ),
]);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};
const server = createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, 'http://127.0.0.1').pathname,
    );
    const file = resolve(repositoryRoot, `.${pathname}`);
    // 검수 서버는 시안과 명시한 자산만 제공하며 저장소의 다른 자료는 노출하지 않는다.
    if (!allowed.has(file)) return void response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime[extname(file)] });
    response.end(readFileSync(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const failures = [];
const scenarios = [];
const ids = [
  'launch',
  'login',
  'my-trips',
  'create',
  'place-search',
  'edit',
  'map',
  'save',
  'account',
];
let browser;
function check(condition, message) {
  if (!condition) failures.push(message);
}

async function measure(page) {
  return page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    fonts:
      document.fonts.check('400 16px TransitPretendard') &&
      document.fonts.check('700 16px TransitPretendard') &&
      document.fonts.check('16px TransitIcons'),
    smallTargets: [...document.querySelectorAll('button,select')]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && (b.width < 47.5 || b.height < 47.5);
      })
      .map((e) => e.id || e.getAttribute('aria-label') || e.textContent.trim()),
    clipped: [
      ...document.querySelectorAll(
        '.phone button,.phone h2,.phone h3,.phone p,.phone .input-display',
      ),
    ]
      .filter(
        (e) =>
          e.getBoundingClientRect().width > 0 &&
          (e.scrollWidth > e.clientWidth + 2 ||
            e.scrollHeight > e.clientHeight + 2),
      )
      .map((e) => e.textContent.trim()),
    images: [...document.querySelectorAll('img')].every(
      (e) => e.complete && e.naturalWidth > 0,
    ),
    obscuredLabels: [...document.querySelectorAll('.detailed-map')].flatMap(
      (map) => {
        const controls = map
          .querySelector('.map-controls')
          .getBoundingClientRect();
        return [...map.querySelectorAll('.map-label')]
          .filter((label) => {
            const b = label.getBoundingClientRect();
            return (
              b.width > 0 &&
              b.left < controls.right &&
              b.right > controls.left &&
              b.top < controls.bottom &&
              b.bottom > controls.top
            );
          })
          .map((label) => label.textContent);
      },
    ),
  }));
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    locale: 'ko-KR',
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 1000 },
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`JS: ${e.message}`));
  page.on('request', (request) =>
    check(request.url().startsWith(origin), `외부 요청: ${request.url()}`),
  );
  await page.goto(`${origin}/outputs/mvp-screens/index.html`);
  await page.evaluate(() => document.fonts.ready);
  check(
    JSON.stringify(
      await page
        .locator('.journey-card')
        .evaluateAll((cards) => cards.map((c) => c.dataset.screen)),
    ) === JSON.stringify(ids),
    '아홉 화면 순서',
  );
  for (const id of ids) {
    const nav = page.locator(`[data-screen=${id}] .gnb`);
    const root = ['my-trips', 'place-search', 'account'].includes(id);
    check((await nav.count()) === Number(root), `${id}: GNB 표시 정책`);
    if (root) {
      check((await nav.locator('button').count()) === 3, `${id}: GNB 3개 메뉴`);
      check(
        (await nav.locator('[aria-current=page]').count()) === 1,
        `${id}: GNB 선택 상태`,
      );
    }
  }
  const rootHeaders = await page
    .locator('.root-header')
    .evaluateAll((headers) =>
      headers.map((header) => ({
        height: header.getBoundingClientRect().height,
        fontSize: getComputedStyle(header.querySelector('h2')).fontSize,
        lineHeight: getComputedStyle(header.querySelector('h2')).lineHeight,
      })),
    );
  check(
    rootHeaders.every(
      (h) => h.height >= 56 && h.fontSize === '20px' && h.lineHeight === '28px',
    ),
    '루트 헤더 공통 규격',
  );
  check(
    await page
      .locator('[data-screen=edit] .app-footer button')
      .getByText('일정 저장')
      .isVisible(),
    '편집에서 직접 저장',
  );
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.locator('#theme').click();
    const layout = await measure(page);
    check(
      !layout.overflow &&
        !layout.clipped.length &&
        !layout.smallTargets.length &&
        layout.fonts &&
        layout.images,
      `전체 ${theme}: ${JSON.stringify(layout)}`,
    );
    await page.screenshot({
      path: `${output}/journey-${theme}.png`,
      fullPage: true,
    });
    scenarios.push({ id: `journey-${theme}`, ...layout });
  }
  await page.locator('#theme').click();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['light', 'dark']) {
      if ((await page.locator('html').getAttribute('data-theme')) !== theme)
        await page.locator('#theme').click();
      for (const scale of [1, 1.3, 2]) {
        await page.locator('#scale').selectOption(String(scale));
        for (const id of ids) {
          await page.locator('#stage').selectOption(id);
          const layout = await measure(page);
          const name = `${id}-${theme}-${width}-${Math.round(scale * 100)}`;
          check(!layout.overflow, `${name}: 가로 넘침`);
          check(
            !layout.obscuredLabels.length,
            `${name}: 지도 라벨 가림 ${layout.obscuredLabels.join('/')}`,
          );
          check(
            !layout.clipped.length,
            `${name}: 글자 잘림 ${layout.clipped.join('/')}`,
          );
          check(
            !layout.smallTargets.length,
            `${name}: 조작 영역 ${layout.smallTargets.join('/')}`,
          );
          check(layout.fonts && layout.images, `${name}: 자산 불러오기`);
          if (width === 390 && scale === 1)
            await page
              .locator(`[data-screen=${id}]`)
              .screenshot({ path: `${output}/${name}.png` });
          if (width === 320 && scale === 2)
            await page
              .locator(`[data-screen=${id}]`)
              .screenshot({ path: `${output}/${name}.png` });
          scenarios.push({ id: name, ...layout });
        }
      }
    }
  }
  await page.locator('#scale').selectOption('1');
  await page.locator('#stage').selectOption('place-search');
  await page.locator('#search-view-toggle').click();
  check(await page.locator('#search-list-state').isVisible(), '검색 목록 전환');
  check(
    (
      await page.locator('#search-view-toggle').getAttribute('aria-label')
    ).includes('지도'),
    '목록의 지도 복귀 이름',
  );
  check(
    (await page.locator('.search-list-actions').count()) === 2 &&
      (await page.locator('.search-list-actions button').count()) === 4,
    '목록의 장소 확인·추가 동등 제공',
  );
  await page.locator('#search-view-toggle').click();
  check(await page.locator('#search-map-state').isVisible(), '검색 지도 복귀');
  for (const state of ['list', 'empty', 'error', 'map']) {
    await page.locator('#search-state').selectOption(state);
    check(
      await page.locator(`#search-${state}-state`).isVisible(),
      `${state}: 검색 상태 표시`,
    );
    if (state !== 'map')
      await page
        .locator('[data-screen=place-search]')
        .screenshot({ path: `${output}/search-${state}.png` });
    await page.setViewportSize({ width: 320, height: 900 });
    await page.locator('#scale').selectOption('2');
    const layout = await measure(page);
    check(
      !layout.overflow && !layout.clipped.length && !layout.smallTargets.length,
      `search-${state}-200: ${JSON.stringify(layout)}`,
    );
    scenarios.push({ id: `search-${state}-320-200`, ...layout });
    await page.locator('#scale').selectOption('1');
  }
  await page.locator('#stage').selectOption('save');
  for (const state of ['unknown', 'failure', 'success']) {
    await page.locator('#save-state').selectOption(state);
    const title = await page.locator('#result-title').textContent();
    check(
      state === 'success'
        ? title.includes('저장했어요')
        : !title.includes('저장했어요'),
      `${state}: 성공 오인`,
    );
    check(
      await page.locator('[data-screen=save] .warning').isVisible(),
      `${state}: 교통 미확인 경고`,
    );
    if (state !== 'success')
      await page
        .locator('[data-screen=save]')
        .screenshot({ path: `${output}/save-${state}.png` });
  }
  await page.locator('#stage').selectOption('edit');
  await page.locator('[data-screen=edit] .app-footer button').click();
  check(
    (await page.locator('#intent-note').textContent()).includes(
      '지도 확인은 필수가 아닙니다',
    ),
    '시안 버튼 설명',
  );
  await page.locator('#stage').selectOption('map');
  await page.locator('#stage').selectOption('edit');
  check(
    (
      await page.locator('[data-screen=edit] .day.selected').textContent()
    ).includes('DAY 1'),
    '보기 왕복 DAY 유지',
  );
  await page.locator('[data-screen=edit] .trip-title').evaluate((e) => {
    e.textContent =
      '오사카에서 나라와 가까운 소도시까지 천천히 걸어가는 아주 긴 여행 제목';
  });
  await page.locator('#scale').selectOption('2');
  const longTitle = await measure(page);
  check(!longTitle.overflow && !longTitle.clipped.length, '긴 제목·큰 글자');
  scenarios.push({ id: 'long-title-200', ...longTitle });
  await context.close();
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
writeFileSync(
  `${output}/verification.json`,
  `${JSON.stringify({ revision: tokens.revision, environment: 'Windows Chrome headless / ko-KR / reduced motion', scenarios, failures, limits: 'HTML 시안 검수. 실제 앱·인증·지도 SDK·서버 저장·스크린리더·실기기는 미검증.' }, null, 2)}\n`,
);
process.stdout.write(
  `MVP 시안: ${scenarios.length}개 조건, 오류 ${failures.length}개\n`,
);
for (const failure of failures) process.stderr.write(`${failure}\n`);
if (failures.length) process.exitCode = 1;
