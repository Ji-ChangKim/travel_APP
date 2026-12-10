import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding } from './onboarding';

// 카드 중첩, 주요 버튼 수, 터치 영역을 실제 화면에서 잰다.
function measureScreen(page: Page) {
  return page.evaluate(() => {
    const coral = 'rgb(255, 107, 87)';
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return box.width > 0 && box.height > 0 && style.visibility !== 'hidden';
    };
    const isCard = (element: Element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      const filled = style.backgroundColor !== 'rgba(0, 0, 0, 0)';
      const outlined =
        parseFloat(style.borderTopWidth) > 0 &&
        parseFloat(style.borderLeftWidth) > 0;
      const radius = parseFloat(style.borderTopLeftRadius);
      return (
        (filled || outlined) &&
        radius >= 8 &&
        radius < 100 &&
        box.width >= 120 &&
        box.height >= 56 &&
        !element.closest('[role=button],button')
      );
    };
    const cards = [...document.querySelectorAll('div')].filter(
      (element) => visible(element) && isCard(element),
    );
    const depth = (element: Element) => {
      let level = 1;
      for (let at = element.parentElement; at; at = at.parentElement)
        if (cards.includes(at as HTMLDivElement)) level += 1;
      return level;
    };
    const buttons = [
      ...document.querySelectorAll('[role=button],button'),
    ].filter(visible);
    // 칩처럼 안쪽에 표면을 그린 버튼도 주요 버튼으로 함께 센다.
    const isPrimary = (button: Element) => {
      const box = button.getBoundingClientRect();
      return [button, ...button.querySelectorAll('div')].some((element) => {
        const inner = element.getBoundingClientRect();
        return (
          getComputedStyle(element).backgroundColor === coral &&
          inner.width * inner.height >= box.width * box.height * 0.6
        );
      });
    };
    const name = (element: Element) =>
      element.getAttribute('aria-label') ||
      (element as HTMLElement).innerText ||
      '';
    return {
      cardDepth: cards.reduce((most, card) => Math.max(most, depth(card)), 0),
      primary: buttons.filter(isPrimary).map(name),
      smallTargets: buttons
        .filter((button) => button.getBoundingClientRect().height < 47.5)
        .map(name),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

// 공통 화면 규칙을 한 화면씩 확인한다.
async function expectScreenRules(page: Page, screen: string) {
  await page.waitForTimeout(1200);
  const result = await measureScreen(page);
  expect(result.cardDepth, `${screen}: 카드 중첩`).toBeLessThanOrEqual(1);
  expect(
    result.primary.length,
    `${screen}: ${result.primary}`,
  ).toBeLessThanOrEqual(1);
  expect(result.smallTargets, `${screen}: 48dp 미만`).toEqual([]);
  expect(result.overflow, `${screen}: 가로 넘침`).toBe(false);
}

test('공통 화면 규칙: 카드 한 겹·주요 버튼 1개·터치 48dp', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true }).first();

  await page.goto('/');
  // 검사용 번들에는 서버가 없어 시작 안내에서 게스트 경로로 들어간다.
  await button('게스트로 둘러보기').click({ timeout: 30000 });
  await completeOnboarding(page);
  await expect(button('새 여행 만들기')).toBeVisible();
  await expectScreenRules(page, '빈 홈');

  await page.goto('/footprints');
  await expectScreenRules(page, '커뮤니티');

  await page.goto('/new-trip');
  await expectScreenRules(page, '여행 만들기');
  // 11-22 Figma 06 흐름: 여행 이름 → 어디로 떠나나요(직접 입력) → 여행 만들고 장소 담기.
  await page
    .getByRole('textbox', { name: '여행 이름', exact: true })
    .fill('오사카 감성 여행');
  await button('어디로 떠나나요?').click();
  const sheet = page.locator('[data-testid="app-modal"]').last();
  await sheet.getByRole('textbox', { name: '국가', exact: true }).fill('일본');
  await sheet
    .getByRole('textbox', { name: '도시·지역', exact: true })
    .fill('오사카');
  await sheet
    .getByRole('textbox', { name: '현지 시간대', exact: true })
    .fill('Asia/Tokyo');
  await sheet.getByRole('button', { name: '내용 반영', exact: true }).click();
  await button('여행 만들고 장소 담기').click();
  await page.waitForURL(/\/trips\//);
  const trip = new URL(page.url()).pathname;
  await expectScreenRules(page, '빈 여행 상세');

  // 11-20 개편으로 없어진 가계부·공유 탭과 옛 도시 가이드·설정 화면은 검사하지 않는다.
  for (const [screen, path] of [
    ['여행 상세', trip],
    ['홈', '/'],
    ['내 여행', '/plans'],
    ['지도', '/map'],
    ['MY', '/my'],
  ] as const) {
    await page.goto(path);
    await expectScreenRules(page, screen);
  }
});
