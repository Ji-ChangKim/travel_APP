import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';
import repositoryPaths from '../shared/repository-paths.cjs';
import { loadTransitDesignTokens } from '../shared/transit-design-tokens.mjs';

const { repositoryRoot, repositoryPath } = repositoryPaths;
const { resolved: tokens } = loadTransitDesignTokens();
const output = repositoryPath('outputs/transit-design-system');
const boardPath = repositoryPath('outputs/transit-design-system/index.html');
const fontRoot = repositoryPath('apps/mobile/assets/fonts/pretendard');
const allowed = new Set([
  boardPath,
  repositoryPath('apps/mobile/assets/destinations/tokyo.jpg'),
  repositoryPath(
    'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
  ),
]);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.jpg': 'image/jpeg',
};
const server = createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, 'http://127.0.0.1').pathname,
    );
    const file = resolve(repositoryRoot, `.${pathname}`);
    // 보드 검수 서버가 프로젝트의 비공개 자료를 제공하지 않도록 자산을 제한한다.
    if (!allowed.has(file) && !file.startsWith(`${fontRoot}${sep}`)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
    });
    response.end(readFileSync(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const failures = [];
const scenarios = [];
let browser;

function check(condition, message) {
  if (!condition) failures.push(message);
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const width of [320, 390, 768, 1100]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: 'ko-KR',
      reducedMotion: 'reduce',
      hasTouch: true,
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => failures.push(`JS 오류: ${error.message}`));
    const scales = width === 1100 ? [1] : tokens.accessibility.testTextScales;
    for (const theme of ['light', 'dark']) {
      for (const scale of scales) {
        const id = `${theme}-${width}-${Math.round(scale * 100)}`;
        await page.goto(`${origin}/outputs/transit-design-system/index.html`);
        await page.evaluate(() => document.fonts.ready);
        if (theme === 'dark') await page.locator('#theme-toggle').click();
        await page.locator('#text-scale').selectOption(String(scale));
        const layout = await page.evaluate(() => ({
          theme: document.documentElement.dataset.theme,
          font:
            document.fonts.check('400 16px TransitPretendard') &&
            document.fonts.check('700 16px TransitPretendard'),
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          overflowElements: [...document.querySelectorAll('main *')]
            .filter(
              (element) =>
                element.getBoundingClientRect().right > innerWidth + 1,
            )
            .slice(0, 8)
            .map((element) => ({
              tag: element.tagName,
              name: element.className,
            })),
          smallTargets: [...document.querySelectorAll('button,input,select')]
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return (
                box.width > 0 &&
                box.height > 0 &&
                (box.width < 47.5 || box.height < 47.5)
              );
            })
            .map((element) => element.id || element.textContent.trim()),
          clippedText: [
            ...document.querySelectorAll(
              '.place-title,.app-title,.status,.btn',
            ),
          ]
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return (
                box.width > 0 &&
                (element.scrollWidth > element.clientWidth + 2 ||
                  element.scrollHeight > element.clientHeight + 2)
              );
            })
            .map((element) => element.textContent.trim()),
        }));
        check(layout.theme === theme, `${id}: 테마 전환 실패`);
        check(layout.font, `${id}: Pretendard 불러오기 실패`);
        check(!layout.overflow, `${id}: 가로 넘침`);
        check(
          layout.smallTargets.length === 0,
          `${id}: 작은 조작 영역 ${layout.smallTargets.join(', ')}`,
        );
        check(
          layout.clippedText.length === 0,
          `${id}: 텍스트 잘림 ${layout.clippedText.join(', ')}`,
        );
        await page.screenshot({ path: `${output}/${id}.png`, fullPage: true });
        await page.locator('[data-view="map"]').click();
        check(
          await page.locator('#schedule-view').isHidden(),
          `${id}: 지도 전환 후 일정이 남음`,
        );
        check(
          await page.locator('#map-view').isVisible(),
          `${id}: 지도 도식이 보이지 않음`,
        );
        await page.locator('#sheet-open').click();
        check(
          await page.locator('#place-sheet').isVisible(),
          `${id}: 시트 열기 실패`,
        );
        await page.keyboard.press('Escape');
        check(
          await page.locator('#place-sheet').isHidden(),
          `${id}: 시트 닫기 실패`,
        );
        check(
          await page
            .locator('#sheet-open')
            .evaluate((element) => element === document.activeElement),
          `${id}: 시트 초점 복귀 실패`,
        );
        await page.locator('[data-view="schedule"]').click();
        check(
          await page.locator('#schedule-view').isVisible(),
          `${id}: 일정 복귀 실패`,
        );
        const add = page.locator('#place-add');
        await add.click();
        check(
          (await add.getAttribute('aria-pressed')) === 'true',
          `${id}: 장소 선택 실패`,
        );
        await add.click();
        check(
          (await add.getAttribute('aria-pressed')) === 'false',
          `${id}: 장소 선택 해제 실패`,
        );
        scenarios.push({ id, ...layout, screenshot: `${id}.png` });
      }
    }
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
writeFileSync(
  `${output}/board-verification.json`,
  `${JSON.stringify(
    {
      revision: tokens.revision,
      environment: 'Chrome headless / Windows / ko-KR / reduced motion',
      scenarios,
      failures,
      limits:
        '컴포넌트 보드 웹 검수. 네이티브 앱·실제 지도·서버 저장·광고 SDK·VoiceOver/TalkBack 검증 아님.',
    },
    null,
    2,
  )}\n`,
);
for (const failure of failures) process.stderr.write(`${failure}\n`);
process.stdout.write(
  `디자인 보드: ${scenarios.length}개 조건, 오류 ${failures.length}개\n`,
);
if (failures.length) process.exitCode = 1;
