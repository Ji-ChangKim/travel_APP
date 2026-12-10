import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import tokens from '../../docs/02. 디자인/00. 공통규격/design-tokens.json';
import entryCopy from '../../apps/mobile/src/features/travel-planner/ui/accountEntryCopy.json';
import messages from '../../docs/02. 디자인/00. 공통규격/mvp-screen-copy.json';
import sheetMessages from '../../apps/mobile/src/features/travel-planner/ui/sheetCopy.json';
import placeMessages from '../../apps/mobile/src/features/travel-planner/ui/placeDetailsCopy.json';
import legacyMessages from '../../apps/mobile/src/features/localization/messages.json';

type Locale = 'ko' | 'ja' | 'en';
type AuthMode = 'member-fixture' | 'guest-fixture' | 'signed-out-fixture';
type Probe = { writes: string[]; external: string[]; errors: string[] };
type BrowserProbe = Window & {
  plannerHeaderProbe?: { databaseAttempts: string[] };
};
const probes = new WeakMap<Page, Probe>();
const owner = '00000000-0000-4000-8000-000000000001';
const origin = 'http://127.0.0.1:8810';
const active =
  ':visible:not([aria-hidden="true"]):not([aria-hidden="true"] *):not([inert]):not([inert] *)';
const currentHeader = (page: Page) =>
  page.locator(`[data-testid="screen-header"]${active}`).last();
const currentModal = (page: Page) =>
  page.locator(`[data-testid="app-modal"]${active}`).last();

function translate(source: string, locale: Locale): string {
  if (locale === 'ko') return source;
  const entry = (legacyMessages as Record<string, string[]>)[source];
  if (!entry) throw new Error(`Missing shared UI translation: ${source}`);
  return entry[locale === 'en' ? 0 : 1]!;
}

async function fixture(
  page: Page,
  locale: Locale,
  mode: AuthMode = 'member-fixture',
  tripsFail = false,
): Promise<Probe> {
  const probe: Probe = { writes: [], external: [], errors: [] };
  probes.set(page, probe);
  page.on('pageerror', (error) => probe.errors.push(error.message));
  // workspace.spec.ts와 같은 get-session/profile 응답 경계만 대체한다. 실제 Google 인증 검사가 아니다.
  await page.addInitScript(
    ({ locale, mode, owner }) => {
      localStorage.setItem('tripprint.language.v1', locale);
      localStorage.setItem('tripprint.startup.intro.v1', 'seen');
      if (mode === 'member-fixture')
        localStorage.setItem(
          'wherego.cloud.session.v1',
          'fixture-header-session',
        );
      else if (mode === 'guest-fixture')
        localStorage.setItem(
          'wherego_guest_profile_session',
          JSON.stringify({
            id: owner,
            nickname: '격리 검수 사용자',
            authProvider: 'guest',
            nicknameConfigured: false,
            onboardingCompleted: true,
            avatarUrl: null,
            osPlatform: 'web',
            active: true,
            createdAt: '2026-11-20T00:00:00Z',
            updatedAt: '2026-11-20T00:00:00Z',
          }),
        );
      const state = { databaseAttempts: [] as string[] };
      (window as BrowserProbe).plannerHeaderProbe = state;
      // 26.11.26 기기 DB 사용을 승인했다. 테스트마다 새 브라우저라 열기는 허용하고, DB 삭제만 막는다.
      Object.defineProperty(indexedDB, 'deleteDatabase', {
        configurable: true,
        value(name: string) {
          state.databaseAttempts.push(`delete:${name}`);
          throw new Error('QA_DATABASE_CHANGE_FORBIDDEN');
        },
      });
    },
    { locale, mode, owner },
  );
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) {
      probe.external.push(request.url());
      await route.abort();
      return;
    }
    const api =
      url.pathname.startsWith('/api/') || url.pathname.startsWith('/public/');
    if (!api) return route.fallback();
    if (request.method() !== 'GET') {
      probe.writes.push(`${request.method()} ${url.pathname}`);
      await route.fulfill({
        status: 503,
        json: { error: { code: 'QA_WRITES_FORBIDDEN' } },
      });
      return;
    }
    if (url.pathname === '/api/auth/get-session')
      return route.fulfill({
        json:
          mode === 'signed-out-fixture'
            ? { user: null, session: null }
            : {
                user: {
                  id: owner,
                  name: '격리 검수 사용자',
                  email: 'header-fixture@example.invalid',
                  image: null,
                  createdAt: '2026-11-20T00:00:00Z',
                  updatedAt: '2026-11-20T00:00:00Z',
                },
                session: { id: owner },
              },
      });
    if (url.pathname === '/api/v1/profile')
      return route.fulfill({
        json: {
          data: {
            id: owner,
            nickname: '격리 검수 사용자',
            nicknameConfigured: false,
            avatarUrl: null,
            authProvider: 'google',
            linkedId: owner,
            linkedAt: '2026-11-20T00:00:00Z',
            onboardingCompleted: true,
            osPlatform: 'web',
            createdAt: '2026-11-20T00:00:00Z',
            updatedAt: '2026-11-20T00:00:00Z',
          },
          meta: { requestId: 'header-fixture' },
        },
      });
    if (url.pathname === '/api/v1/trips')
      return route.fulfill(
        tripsFail
          ? { status: 503, json: { error: { code: 'BACKEND_UNAVAILABLE' } } }
          : { json: { data: [], meta: { requestId: 'header-fixture' } } },
      );
    if (url.pathname === '/public/startup')
      return route.fulfill({
        json: {
          data: {
            protocolVersion: 1,
            commonDataVersion: 'a'.repeat(64),
            guestDataVersion: 1,
          },
        },
      });
    return route.fulfill({
      status: 503,
      json: { error: { code: 'QA_READ_UNAVAILABLE' } },
    });
  });
  return probe;
}

async function scaleText(page: Page, scale: number) {
  await page.evaluate(async (factor) => {
    document.documentElement.style.fontSize = `${16 * factor}px`;
    window.dispatchEvent(new Event('resize'));
    await document.fonts.ready;
  }, scale);
  const title = page.locator(`[data-testid="screen-title"]${active}`).last();
  const isTravelName = await title
    .locator('xpath=ancestor::*[@data-testid="trip-overview-hero"]')
    .count();
  await expect(title).toHaveCSS(
    'font-size',
    `${(isTravelName ? 24 : 20) * scale}px`,
  );
}

async function geometry(
  page: Page,
  scale: number,
  name: string,
  info: TestInfo,
) {
  await scaleText(page, scale);
  const metrics = await page.evaluate(() => {
    function visible(node: Element) {
      return (
        node.getClientRects().length > 0 &&
        !node.closest('[aria-hidden="true"],[inert]') &&
        getComputedStyle(node).visibility !== 'hidden'
      );
    }
    function box(node: Element) {
      const rect = node.getBoundingClientRect();
      return {
        x: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      };
    }
    const titles = Array.from(
      document.querySelectorAll('[data-testid="screen-title"]'),
    )
      .filter(visible)
      .map((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const glyphs = [];
        let child: Node | null;
        while ((child = walker.nextNode())) {
          for (
            let index = 0;
            index < (child.textContent?.length || 0);
            index++
          ) {
            if (/\s/.test(child.textContent![index]!)) continue;
            range.setStart(child, index);
            range.setEnd(child, index + 1);
            glyphs.push(
              ...Array.from(range.getClientRects()).map((line) => ({
                left: line.left,
                right: line.right,
                top: line.top,
                bottom: line.bottom,
              })),
            );
          }
        }
        return {
          text: node.textContent,
          travelName: Boolean(
            node.closest('[data-testid="trip-overview-hero"]'),
          ),
          fontSize: parseFloat(style.fontSize),
          lineHeight: parseFloat(style.lineHeight),
          weight: style.fontWeight,
          align: style.textAlign,
          ...box(node),
          top: rect.top,
          bottom: rect.bottom,
          scrollWidth: node.scrollWidth,
          clientWidth: node.clientWidth,
          glyphs,
        };
      });
    const headers = Array.from(
      document.querySelectorAll('[data-testid="screen-header-row"]'),
    )
      .filter(visible)
      .map((node) => ({
        ...box(node),
        children: node.childElementCount,
        buttons: Array.from(node.querySelectorAll('[role="button"]'))
          .filter(visible)
          .map(box),
      }));
    const controls = Array.from(
      document.querySelectorAll(
        '[role="button"],[role="tab"],[role="checkbox"],input,textarea',
      ),
    )
      .filter(visible)
      .map((node) => ({
        name: node.getAttribute('aria-label') || node.textContent,
        ...box(node),
      }));
    const navigation = Array.from(
      document.querySelectorAll('[data-testid="global-navigation"]'),
    )
      .filter(visible)
      .map((node) => ({
        ...box(node),
        background: getComputedStyle(node).backgroundColor,
        color: getComputedStyle(node).color,
        buttons: Array.from(node.querySelectorAll('[role="tab"]')).map(
          (tab) => ({
            ...box(tab),
            label: tab.getAttribute('aria-label'),
            background: getComputedStyle(tab).backgroundColor,
            color: getComputedStyle(tab).color,
            contents: Array.from(tab.querySelectorAll('[dir="auto"]')).map(
              (content) => ({
                text: content.textContent,
                color: getComputedStyle(content).color,
                background: getComputedStyle(content).backgroundColor,
                icon: Boolean(
                  content.closest('[data-testid="navigation-icon-slot"]'),
                ),
              }),
            ),
          }),
        ),
      }));
    function color(value: string): number[] {
      return (value.match(/[\d.]+/g) || []).map(Number);
    }
    function luminance(channels: number[]) {
      return channels
        .slice(0, 3)
        .map((channel) => {
          const value = channel / 255;
          return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!,
          0,
        );
    }
    const contrasts = Array.from(
      document.querySelectorAll(
        '[data-testid="screen-title"],[role="tab"] [dir="auto"],[role="button"] [dir="auto"]',
      ),
    )
      .filter(visible)
      .filter((node) => !node.closest('[aria-disabled="true"],[disabled]'))
      .map((node) => {
        const fg = color(getComputedStyle(node).color);
        let parent: Element | null = node;
        let bg: number[] = [];
        while (parent) {
          bg = color(getComputedStyle(parent).backgroundColor);
          if (bg.length === 3 || bg[3] === 1) break;
          parent = parent.parentElement;
        }
        const front = luminance(fg),
          back = luminance(bg.length ? bg : [255, 255, 255]);
        return {
          text: node.textContent,
          icon: Boolean(node.closest('[data-testid="navigation-icon-slot"]')),
          ratio:
            (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05),
        };
      });
    return {
      titles,
      headers,
      controls,
      navigation,
      contrasts,
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  await info.attach(`${name}-metrics`, {
    body: JSON.stringify(metrics),
    contentType: 'application/json',
  });
  expect(metrics.documentWidth, name).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.titles.length, name).toBeGreaterThan(0);
  for (const title of metrics.titles) {
    expect(title.fontSize, `${name}: ${title.text}`).toBe(
      (title.travelName ? 24 : 20) * scale,
    );
    expect(title.lineHeight, name).toBe((title.travelName ? 32 : 28) * scale);
    expect(title.weight, name).toBe('700');
    expect(title.align, name).toBe('left');
    expect(title.scrollWidth, name).toBeLessThanOrEqual(title.clientWidth + 1);
    for (const glyph of title.glyphs) {
      expect(glyph.left, name).toBeGreaterThanOrEqual(title.x - 1);
      expect(glyph.right, name).toBeLessThanOrEqual(title.right + 1);
      expect(glyph.top, name).toBeGreaterThanOrEqual(title.top - 1);
      expect(glyph.bottom, name).toBeLessThanOrEqual(title.bottom + 1);
    }
  }
  for (const header of metrics.headers) {
    expect(header.height, name).toBeGreaterThanOrEqual(55.9);
    expect(header.children, name).toBeGreaterThan(0);
    for (const button of header.buttons) {
      expect(button.x, name).toBeGreaterThanOrEqual(0);
      expect(button.right, name).toBeLessThanOrEqual(metrics.viewport + 1);
    }
  }
  for (const control of metrics.controls) {
    expect(control.width, `${name}: ${control.name}`).toBeGreaterThanOrEqual(
      47.9,
    );
    expect(control.height, `${name}: ${control.name}`).toBeGreaterThanOrEqual(
      47.9,
    );
  }
  for (const navigation of metrics.navigation) {
    expect(navigation.height, name).toBeGreaterThanOrEqual(63.9);
    expect(navigation.buttons).toHaveLength(4);
    for (const button of navigation.buttons) {
      expect(button.x, name).toBeGreaterThanOrEqual(0);
      expect(button.right, name).toBeLessThanOrEqual(metrics.viewport + 1);
    }
  }
  expect(metrics.contrasts.length, name).toBeGreaterThan(0);
  for (const contrast of metrics.contrasts)
    expect(contrast.ratio, `${name}: ${contrast.text}`).toBeGreaterThanOrEqual(
      contrast.icon ? 3 : 4.5,
    );
}

async function rootNavigation(page: Page, locale: Locale) {
  const nav = page.getByTestId('global-navigation');
  await expect(nav).toHaveCount(1);
  const labels = [
    messages[locale].home,
    messages[locale].trips,
    messages[locale].mapTab,
    messages[locale].mine,
  ];
  await expect(nav.getByRole('tab')).toHaveCount(labels.length);
  for (const [index, label] of labels.entries()) {
    await expect(nav.getByRole('tab').nth(index)).toHaveAttribute(
      'aria-label',
      label,
    );
    await expect(
      nav.getByRole('tab').nth(index).getByText(label, { exact: true }),
    ).toBeVisible();
  }
  return nav;
}

test('저장 장소를 담아 같은 일정으로 복귀하고 실제 이탈 때만 확인한다', async ({
  page,
}) => {
  await fixture(page, 'ko');
  const snapshot = JSON.parse(
    readFileSync('tests/fixtures/puzzle-review-workspace.json', 'utf8'),
  );
  const { trip } = snapshot;
  const label = '다시 찾은 서울숲';
  const place = {
    tripId: trip.id,
    country: trip.country,
    city: trip.city,
    visit: { ...snapshot.itinerary[0], title: label },
  };
  await page.route('**/api/v1/trips', (route) =>
    route.fulfill({ json: { data: [trip], meta: { requestId: 'list' } } }),
  );
  await page.route(`**/trips/${trip.id}/workspace`, (route) =>
    route.fulfill({
      json: { data: snapshot, meta: { requestId: 'workspace' } },
    }),
  );
  await page.route('**/api/v1/planner/places**', (route) =>
    route.fulfill({ json: { data: [place], meta: { requestId: 'places' } } }),
  );
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.goto(`/trips/${trip.id}`);
  await button('DAY 2').click();
  await button('일정 추가').click();
  await button(messages.ko.ownPlaces).click();
  await button(messages.ko.addPlace).click();
  await expect(page.getByText(/DAY 2에 추가했어요/)).toBeVisible();
  await currentHeader(page).getByRole('button').first().click();
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}$`));
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(button(messages.ko.saveCloud)).toBeEnabled();
  await currentHeader(page).getByRole('button').first().click();
  await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
    '작성 중인 내용을 버릴까요?',
  );
  await currentModal(page)
    .getByRole('button', { name: '계속 작성', exact: true })
    .click();
  await expect(page.getByText(label, { exact: true })).toBeVisible();
});

test.beforeAll(() => {
  expect(tokens.typography.section).toMatchObject({
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 700,
  });
  expect(
    readFileSync('apps/mobile/src/services/deviceDatabasePolicy.ts', 'utf8'),
  ).toMatch(/plannerDatabaseEnabled\s*=\s*true/);
});

test.afterEach(async ({ page }, info) => {
  const probe = probes.get(page);
  if (!probe || page.isClosed()) return;
  const databaseAttempts = await page.evaluate(
    () => (window as BrowserProbe).plannerHeaderProbe?.databaseAttempts || [],
  );
  await info.attach('verification-scope', {
    body: JSON.stringify({
      ...probe,
      databaseAttempts,
      limitations:
        '격리 인증 응답·읽기/오류/메모리 초안 검사. Google 로그인·서버 저장·DB 생성/이전·Android 검증 아님.',
    }),
    contentType: 'application/json',
  });
  expect(probe.writes).toEqual([]);
  expect(probe.external).toEqual([]);
  expect(probe.errors).toEqual([]);
  expect(databaseAttempts).toEqual([]);
});

// H01~H05: Figma 플로우의 4탭(홈·내 여행·지도·마이)과 20/28·56 최소 터치/대비 기준을 검사한다.
for (const locale of ['ko', 'ja', 'en'] as const)
  for (const width of [320, 390, 430])
    for (const scale of [1, 2])
      for (const colorScheme of ['light', 'dark'] as const)
        test(`헤더 규격·WCAG AA·GNB 통합 ${locale} ${width} ${scale * 100}% ${colorScheme}`, async ({
          page,
        }, info) => {
          const mode = scale === 1 ? 'guest-fixture' : 'member-fixture';
          await fixture(page, locale, mode);
          await page.setViewportSize({ width, height: 900 });
          await page.emulateMedia({ colorScheme });
          await page.goto('/my');
          await expect(page.getByTestId('planner-account')).toBeVisible();
          await geometry(page, scale, 'account', info);
          let nav = await rootNavigation(page, locale);
          await nav
            .getByRole('tab', { name: messages[locale].trips, exact: true })
            .click();
          await expect(page.getByTestId('planner-trip-list')).toBeVisible();
          await expect(
            page.getByText(messages[locale].noTrips, { exact: true }),
          ).toBeVisible();
          await geometry(page, scale, 'trips-empty', info);
          nav = await rootNavigation(page, locale);
          await expect(nav.getByRole('tab').nth(1)).toHaveAttribute(
            'aria-selected',
            'true',
          );
          await nav
            .getByRole('tab', { name: messages[locale].mapTab, exact: true })
            .click();
          await expect(page.getByTestId('planner-map-tab')).toBeVisible();
          await geometry(page, scale, 'map', info);
          await rootNavigation(page, locale);
          await page.goto('/local-records');
          await expect(page.getByTestId('planner-import')).toBeVisible();
          await expect(page.getByTestId('global-navigation')).toHaveCount(0);
          await expect(
            currentHeader(page).getByTestId('screen-title'),
          ).toHaveText(messages[locale].import);
          await geometry(page, scale, 'long-task-title', info);
          await page.goto('/new-trip');
          await expect(page.getByTestId('planner-create')).toBeVisible();
          await expect(page.getByTestId('global-navigation')).toHaveCount(0);
          await geometry(page, scale, 'create', info);
          await page.screenshot({
            path: info.outputPath(
              `create-${locale}-${width}-${scale}-${colorScheme}.png`,
            ),
            fullPage: true,
          });
        });

for (const locale of ['ko', 'ja', 'en'] as const) {
  test(`여행 목록 조회 오류·재시도 ${locale}`, async ({ page }, info) => {
    // 게스트의 기존 기록 읽기와 분리해 실제 실패 응답을 명시적으로 검증한다.
    await fixture(page, locale, 'member-fixture', true);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/my');
    await expect(page.getByTestId('planner-account')).toBeVisible();
    await (
      await rootNavigation(page, locale)
    )
      .getByRole('tab', { name: messages[locale].trips, exact: true })
      .click();
    await expect(page.getByTestId('planner-trip-list')).toBeVisible();
    const notice = page.getByText(messages[locale].loadFailed, { exact: true });
    const reload = page.getByRole('button', {
      name: messages[locale].reload,
      exact: true,
    });
    await expect(notice).toBeVisible();
    await expect(
      page.getByText(messages[locale].noTrips, { exact: true }),
    ).toHaveCount(0);
    await expect(reload).toBeEnabled();
    await geometry(page, 2, 'trips-query-error', info);
    await expect(
      (await rootNavigation(page, locale)).getByRole('tab').nth(1),
    ).toHaveAttribute('aria-selected', 'true');
    const response = page.waitForResponse(
      (result) =>
        result.request().method() === 'GET' &&
        new URL(result.url()).pathname === '/api/v1/trips',
    );
    await reload.click();
    expect((await response).status()).toBe(503);
    await expect(notice).toBeVisible();
    await expect(reload).toBeEnabled();
  });

  test(`목적지 검색 초기화와 닫기 후 초점 복귀 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/new-trip');
    await expect(page.getByTestId('planner-create')).toBeVisible();
    await scaleText(page, 2);
    const opener = page.getByRole('button', {
      name: messages[locale].createWhere,
      exact: true,
    });
    await opener.click();
    const input = currentModal(page).getByTestId('destination-search');
    await input.fill('검색결과가 없는 도시');
    await expect(currentModal(page).getByTestId('destination-row')).toHaveCount(
      0,
    );
    await geometry(page, 2, 'destination-filter-modal', info);
    await page.keyboard.press('Escape');
    await expect(
      page.locator(`[data-testid="app-modal"]${active}`),
    ).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(input).toHaveValue('');
    await input.fill('일본 삿포로');
    await expect(currentModal(page).getByTestId('destination-row')).toHaveCount(
      1,
    );
    await currentModal(page)
      .getByRole('button', { name: translate('닫기', locale), exact: true })
      .click();
    await expect(
      page.locator(`[data-testid="app-modal"]${active}`),
    ).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test(`헤더 복귀·브라우저 뒤로·미저장 이탈 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    await page.goto('/my');
    await expect(page.getByTestId('planner-account')).toBeVisible();
    await (
      await rootNavigation(page, locale)
    )
      .getByRole('tab', { name: messages[locale].trips, exact: true })
      .click();
    await currentHeader(page)
      .getByRole('button', { name: messages[locale].create, exact: true })
      .click();
    await expect(page.getByTestId('planner-create')).toBeVisible();
    await page
      .getByRole('textbox', { name: messages[locale].title, exact: true })
      .fill('입력한 여행 제목은 보존');
    await currentHeader(page).getByRole('button').first().click();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      translate('작성 중인 내용을 버릴까요?', locale),
    );
    await geometry(page, 1, 'page-leave-modal', info);
    await currentModal(page)
      .getByRole('button', {
        name: translate('계속 작성', locale),
        exact: true,
      })
      .click();
    await expect(
      page.getByRole('textbox', { name: messages[locale].title, exact: true }),
    ).toHaveValue('입력한 여행 제목은 보존');
    await page.goBack();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      translate('작성 중인 내용을 버릴까요?', locale),
    );
    await currentModal(page)
      .getByRole('button', {
        name: translate('내용 버리고 이동', locale),
        exact: true,
      })
      .click();
    await expect(page.getByTestId('planner-trip-list')).toBeVisible();
    await rootNavigation(page, locale);
  });

  test(`언어 선택 모달에서 KR·JP·EN 즉시 반영 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    await page.goto('/my');
    await expect(page.getByTestId('planner-account')).toBeVisible();
    // 언어 행의 접근성 이름은 '언어 한국어'처럼 현재 값을 함께 읽는다.
    const opener = page.getByTestId('my-language');
    await expect(opener).toHaveAttribute(
      'aria-label',
      new RegExp(`^${messages[locale].language} `),
    );
    await opener.click();
    for (const [language, label] of [
      ['ko', '한국어 · KR'],
      ['ja', '日本語 · JP'],
      ['en', 'English · EN'],
    ] as const) {
      await currentModal(page)
        .getByRole('button', { name: label, exact: true })
        .click();
      await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
        messages[language].language,
      );
      await geometry(page, 1, `language-modal-${language}`, info);
    }
    await page.keyboard.press('Escape');
    await expect(currentHeader(page).getByTestId('screen-title')).toHaveText(
      messages.en.mine,
    );
    await expect(page.getByTestId('my-language')).toBeFocused();
    await rootNavigation(page, 'en');
  });

  test(`메모리 초안·긴 원문 제목·저장 없는 일정 복귀 ${locale}`, async ({
    page,
  }, info) => {
    const c = sheetMessages[locale];
    const title = '원문 여행 제목을 길게 적어도 입력과 줄바꿈을 유지해요';
    await fixture(page, locale);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('/new-trip');
    await expect(page.getByTestId('planner-create')).toBeVisible();
    await page
      .getByRole('textbox', { name: messages[locale].title, exact: true })
      .fill(title);
    await page
      .getByRole('button', { name: messages[locale].createWhere, exact: true })
      .click();
    await currentModal(page)
      .getByTestId('destination-search')
      .fill('대한민국 서울');
    await currentModal(page).getByTestId('destination-row').click();
    await page
      .getByRole('button', {
        name: messages[locale].createAndAddPlaces,
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('global-navigation')).toHaveCount(0);
    await geometry(page, 2, 'memory-itinerary-long-title', info);
    await expect(currentHeader(page).getByTestId('screen-title')).toHaveCount(
      0,
    );
    await expect(currentHeader(page).getByRole('button')).toHaveCount(2);
    await expect(
      page.getByText(messages[locale].savedCloud, { exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`memory-itinerary-${locale}.png`),
      fullPage: true,
    });
    const details = placeMessages[locale];
    await page
      .getByRole('button', { name: messages[locale].manual, exact: true })
      .click();
    await currentModal(page)
      .getByRole('textbox', { name: c.placeName, exact: true })
      .fill('직접 입력 장소 원문');
    await currentModal(page)
      .getByRole('textbox', { name: c.address, exact: true })
      .fill('주소 원문 123');
    await currentModal(page)
      .getByRole('button', { name: c.confirm, exact: true })
      .click();
    await page
      .getByRole('button', { name: messages[locale].detail, exact: true })
      .click();
    await expect(page.getByTestId('planner-place-details')).toBeVisible();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      details.title,
    );
    await expect(currentModal(page).getByText('주소 원문 123')).toBeVisible();
    await expect(
      currentModal(page).getByText(details.noCoordinates),
    ).toBeVisible();
    await expect(
      currentModal(page).getByText(details.userSource),
    ).toBeVisible();
    await geometry(page, 2, 'place-details-without-coordinates', info);
    await page.screenshot({
      path: info.outputPath(`place-details-${locale}.png`),
      fullPage: true,
    });
    await currentModal(page)
      .getByRole('button', { name: details.correctPlace, exact: true })
      .click();
    await currentModal(page)
      .getByRole('textbox', { name: c.address, exact: true })
      .fill('수정한 주소 원문 456');
    await currentModal(page)
      .getByRole('button', { name: c.confirm, exact: true })
      .click();
    await expect(
      currentModal(page).getByText('수정한 주소 원문 456', { exact: true }),
    ).toBeVisible();
    await currentModal(page)
      .getByRole('button', { name: details.editVisit, exact: true })
      .click();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      c.visitTitle,
    );
    await expect(
      currentModal(page).getByRole('textbox', {
        name: c.placeName,
        exact: true,
      }),
    ).toHaveValue('직접 입력 장소 원문');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('planner-itinerary')).toBeVisible();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      details.title,
    );
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 844 });
    await scaleText(page, 1);
    await page
      .getByRole('button', { name: messages[locale].map, exact: true })
      .click();
    await expect(page.getByTestId('planner-map-surface')).toBeVisible();
    await expect(page.getByTestId('planner-map-summary')).toBeVisible();
    await expect(
      page.getByTestId('planner-map-summary').getByRole('button', {
        name: messages[locale].dayLabel.replace('{n}', '1'),
        exact: true,
      }),
    ).toBeInViewport();
    await expect(
      page
        .getByTestId('planner-map-summary')
        .getByText('직접 입력 장소 원문', { exact: true }),
    ).toBeVisible();
    await geometry(page, 1, 'map-canvas-and-summary', info);
    await page.screenshot({
      path: info.outputPath(`figma-map-${locale}.png`),
      fullPage: true,
    });
    await page
      .getByRole('button', { name: messages[locale].days, exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(messages[locale].savedCloud, { exact: true }),
    ).toHaveCount(0);
  });
}

for (const locale of ['ko', 'ja', 'en'] as const) {
  test(`Figma 08 지도 내 검색 카테고리 칩 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    const requests: URL[] = [];
    await page.route('**/api/v1/places/search**', (route) => {
      requests.push(new URL(route.request().url()));
      return route.fulfill({
        json: {
          data: [
            {
              id: 'fixture-cafe',
              title: '카페 오사카',
              address: '오사카',
              location: { latitude: 34.69, longitude: 135.5 },
              attributions: [],
            },
          ],
          meta: { requestId: 'category-search' },
        },
      });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/places');
    await expect(page.getByTestId('place-category-chips')).toBeVisible();
    await page
      .getByRole('textbox', { name: messages[locale].places, exact: true })
      .fill('오사카 카페');
    await page.keyboard.press('Enter');
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0]!.searchParams.get('type')).toBeNull();
    await page
      .getByRole('button', { name: messages[locale].categoryCafe, exact: true })
      .click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[1]!.searchParams.get('type')).toBe('cafe');
    await expect(
      page.getByRole('button', {
        name: messages[locale].categoryCafe,
        exact: true,
      }),
    ).toHaveAttribute('aria-selected', 'true');
    await geometry(page, 1, 'figma-category-search', info);
    await page.screenshot({
      path: info.outputPath(`figma-category-${locale}.png`),
      fullPage: true,
    });
  });

  test(`Figma 검색 목록·상세·추가 취소 복귀 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    const example = JSON.parse(
      readFileSync('tests/fixtures/puzzle-review-workspace.json', 'utf8'),
    );
    const places = example.itinerary
      .filter(
        (visit: { type: string }) =>
          visit.type === 'PLACE' || visit.type === 'STAY',
      )
      .map((visit: object) => ({
        tripId: example.trip.id,
        country: example.trip.country,
        city: example.trip.city,
        visit,
      }));
    await page.route('**/api/v1/planner/places**', (route) =>
      route.fulfill({
        json: { data: places, meta: { requestId: 'figma-owned-places' } },
      }),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/places');
    await expect(page.getByTestId('planner-place-search')).toBeVisible();
    await page
      .getByRole('button', { name: messages[locale].ownPlaces, exact: true })
      .click();
    await expect(
      page
        .getByRole('button', { name: messages[locale].detail, exact: true })
        .first(),
    ).toBeVisible();
    await geometry(page, 1, 'figma-search-list', info);
    await page.screenshot({
      path: info.outputPath(`figma-search-${locale}.png`),
      fullPage: true,
    });
    await page
      .getByRole('button', { name: messages[locale].addPlace, exact: true })
      .first()
      .click();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      messages[locale].targetTrip,
    );
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('planner-place-details')).toHaveCount(0);
    await page
      .getByRole('button', { name: messages[locale].detail, exact: true })
      .first()
      .click();
    await expect(page.getByTestId('planner-place-details')).toBeVisible();
    await currentModal(page)
      .getByRole('button', {
        name: placeMessages[locale].addPlace,
        exact: true,
      })
      .click();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      messages[locale].targetTrip,
    );
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('planner-place-details')).toBeVisible();
  });
  test(`2022 계정 진입 원형 버튼·둘러보기·이메일 폼 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale, 'signed-out-fixture');
    const c = entryCopy[locale];
    await page.route('**/api/social/providers', (route) =>
      route.fulfill({
        json: {
          google: true,
          kakao: true,
          naver: true,
          facebook: true,
          apple: true,
        },
      }),
    );
    for (const route of ['/welcome', '/login']) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(route);
      const logo = page.getByRole('img', { name: 'TripPrint', exact: true });
      await expect(logo).toBeVisible();
      await expect(page.getByTestId('entry-hero')).toBeVisible();
      const mark = (await logo.boundingBox())!;
      expect(Math.abs(mark.x + mark.width / 2 - 195)).toBeLessThan(2);
      const boxes = [];
      for (const provider of ['kakao', 'naver', 'facebook', 'apple'] as const) {
        const b = page.getByRole('button', { name: c[provider], exact: true });
        await expect(b).toBeEnabled();
        boxes.push((await b.boundingBox())!);
      }
      for (const [i, b] of boxes.entries()) {
        expect(b.width).toBeGreaterThanOrEqual(48);
        expect(b.y).toBeCloseTo(boxes[0]!.y, 0);
        if (i)
          expect(b.x).toBeGreaterThan(boxes[i - 1]!.x + boxes[i - 1]!.width);
      }
      await page.screenshot({
        path: info.outputPath(
          'account-entry-' + locale + '-' + route.slice(1) + '.png',
        ),
      });
    }
    await page.getByRole('button', { name: c.email, exact: true }).click();
    await expect(currentModal(page).getByRole('textbox').first()).toBeVisible();
    await currentModal(page)
      .getByTestId('screen-header')
      .getByRole('button')
      .first()
      .click();
    await page.getByRole('button', { name: c.signup, exact: true }).click();
    await expect(currentModal(page).getByTestId('screen-title')).toBeVisible();
    await currentModal(page)
      .getByTestId('screen-header')
      .getByRole('button')
      .first()
      .click();
    await page.getByRole('button', { name: c.browse, exact: true }).click();
    await currentModal(page)
      .getByRole('button', { name: /도쿄|東京|Tokyo/ })
      .click();
    await expect(page).toHaveURL(/destinations\/tokyo$/);
    await page.goto('/login');
    await page.setViewportSize({ width: 320, height: 680 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
      window.dispatchEvent(new Event('resize'));
    });
    await expect(page.getByRole('button', { name: c.apple })).toBeVisible();
    await page
      .getByRole('button', { name: c.signup, exact: true })
      .scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.screenshot({
      path: info.outputPath('account-entry-large-' + locale + '.png'),
    });
  });
  test(`Figma 본문 구성·여행 시작 카드·날짜 배지 ${locale}`, async ({
    page,
  }, info) => {
    await fixture(page, locale);
    const example = JSON.parse(
      readFileSync('tests/fixtures/puzzle-review-workspace.json', 'utf8'),
    ).trip;
    await page.route('**/api/v1/trips', (route) =>
      route.fulfill({
        json: {
          data: [{ ...example, ownerId: owner }],
          meta: { requestId: 'figma-isolated-trip' },
        },
      }),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/my');
    await expect(page.getByTestId('planner-account')).toBeVisible();
    await (
      await rootNavigation(page, locale)
    )
      .getByRole('tab', { name: messages[locale].trips, exact: true })
      .click();
    await expect(page.getByTestId('planner-trip-list')).toBeVisible();
    await expect(page.getByText(example.title, { exact: true })).toBeVisible();
    await geometry(page, 1, 'figma-home-composition', info);
    await page.screenshot({
      path: info.outputPath(`figma-home-${locale}.png`),
      fullPage: true,
    });
    await page
      .getByRole('button', { name: messages[locale].create, exact: true })
      .click();
    await expect(page.getByTestId('planner-create-fields')).toBeVisible();
    await geometry(page, 1, 'figma-create-composition', info);
    await page.screenshot({
      path: info.outputPath(`figma-create-${locale}.png`),
      fullPage: true,
    });
  });
}
