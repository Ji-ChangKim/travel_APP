import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';
import tokens from '../../docs/02. 디자인/00. 공통규격/design-tokens.json';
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
      // 승인 보류 상태에서 제품이 실수로 DB를 열더라도 검수가 생성·삭제를 수행하지 않게 막는다.
      Object.defineProperty(indexedDB, 'open', {
        configurable: true,
        value(name: string) {
          state.databaseAttempts.push(`open:${name}`);
          throw new Error('QA_DATABASE_CHANGE_FORBIDDEN');
        },
      });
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
  await expect(
    page.locator(`[data-testid="screen-title"]${active}`).last(),
  ).toHaveCSS('font-size', `${20 * scale}px`);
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
    expect(title.fontSize, `${name}: ${title.text}`).toBe(20 * scale);
    expect(title.lineHeight, name).toBe(28 * scale);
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
    expect(navigation.buttons).toHaveLength(3);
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
    messages[locale].trips,
    messages[locale].places,
    messages[locale].account,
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

test.beforeAll(() => {
  expect(tokens.typography.section).toMatchObject({
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 700,
  });
  expect(
    readFileSync('apps/mobile/src/services/deviceDatabasePolicy.ts', 'utf8'),
  ).toMatch(/plannerDatabaseEnabled\s*=\s*false/);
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

// H01~H05: 이전 4탭·26/36 검사 대신 실제 3탭·20/28·56과 같은 최소 터치/대비 기준을 검사한다.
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
          await expect(nav.getByRole('tab').first()).toHaveAttribute(
            'aria-selected',
            'true',
          );
          await nav
            .getByRole('tab', { name: messages[locale].places, exact: true })
            .click();
          await expect(page.getByTestId('planner-place-search')).toBeVisible();
          await geometry(page, scale, 'places', info);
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
      (await rootNavigation(page, locale)).getByRole('tab').first(),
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

  test(`모달·중첩 뒤로가기·입력 보존 ${locale}`, async ({ page }, info) => {
    const c = sheetMessages[locale];
    await fixture(page, locale);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/new-trip');
    await expect(page.getByTestId('planner-create')).toBeVisible();
    await scaleText(page, 2);
    const opener = page.getByRole('button', {
      name: messages[locale].region,
      exact: true,
    });
    await opener.click();
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      c.regionTitle,
    );
    const country = currentModal(page).getByRole('textbox', {
      name: c.country,
      exact: true,
    });
    await country.fill('직접 적은 국가 원문');
    await page.keyboard.press('Escape');
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      c.leaveTitle,
    );
    await geometry(page, 2, 'nested-leave-modal', info);
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(document.activeElement?.closest('[data-testid="app-modal"]')),
        ),
      )
      .toBe(true);
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(document.activeElement?.closest('[data-testid="app-modal"]')),
        ),
      )
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
      c.regionTitle,
    );
    await expect(country).toHaveValue('직접 적은 국가 원문');
    await expect(country).toBeFocused();
    // 닫기 버튼과 배경을 눌러도 같은 중첩 확인을 거치고 부모 입력을 보존한다.
    for (const dismissal of ['close', 'backdrop']) {
      if (dismissal === 'close') {
        await currentModal(page)
          .getByRole('button', { name: translate('닫기', locale), exact: true })
          .click();
      } else {
        await currentModal(page)
          .getByTestId('action-sheet-dismiss')
          .click({
            position: { x: 1, y: 1 },
          });
      }
      await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
        c.leaveTitle,
      );
      await page.keyboard.press('Escape');
      await expect(currentModal(page).getByTestId('screen-title')).toHaveText(
        c.regionTitle,
      );
      await expect(country).toHaveValue('직접 적은 국가 원문');
    }
    await page.keyboard.press('Escape');
    await currentModal(page)
      .getByRole('button', { name: c.discard, exact: true })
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
    await page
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
    const opener = page.getByRole('button', {
      name: messages[locale].language,
      exact: true,
    });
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
      messages.en.account,
    );
    await expect(
      page.getByRole('button', { name: messages.en.language, exact: true }),
    ).toBeFocused();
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
      .getByRole('button', { name: messages[locale].region, exact: true })
      .click();
    await currentModal(page)
      .getByRole('textbox', { name: c.country, exact: true })
      .fill('직접 입력한 국가');
    await currentModal(page)
      .getByRole('textbox', { name: c.city, exact: true })
      .fill('직접 입력한 지역');
    await currentModal(page)
      .getByRole('textbox', { name: c.timezone, exact: true })
      .fill('Asia/Seoul');
    await currentModal(page)
      .getByRole('button', { name: c.confirm, exact: true })
      .click();
    await page
      .getByRole('button', { name: messages[locale].continue, exact: true })
      .click();
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}$/);
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('global-navigation')).toHaveCount(0);
    await geometry(page, 2, 'memory-itinerary-long-title', info);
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
  test(`Figma 본문 구성·브랜드·회원 진입 ${locale}`, async ({ page }, info) => {
    await fixture(page, locale, 'signed-out-fixture');
    await page.setViewportSize({ width: 390, height: 844 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('/login');
      await expect(page.getByTestId('planner-login')).toBeVisible();
      await expect(
        page.getByTestId('planner-login-introduction'),
      ).toBeVisible();
      await expect(page.getByTestId('planner-login-service')).toBeVisible();
      await expect(
        page
          .getByTestId('planner-login')
          .getByRole('img', { name: 'TripPrint', exact: true }),
      ).toBeVisible();
      const logo = page
        .getByTestId('planner-login-introduction')
        .getByRole('img', { name: 'TripPrint', exact: true });
      const ratio = colorScheme === 'dark' ? 1024 / 320 : 450 / 106;
      await expect
        .poll(async () => {
          const box = await logo.boundingBox();
          return box ? Math.abs(box.height - box.width / ratio) : 100;
        })
        .toBeLessThan(0.5);
      expect((await logo.boundingBox())!.width).toBeCloseTo(176, 0);
      await expect(page.getByRole('button', { name: /Apple/ })).toHaveCount(0);
      await geometry(page, 1, 'figma-login-composition', info);
      await page.screenshot({
        path: info.outputPath(
          `figma-login-${locale}${colorScheme === 'dark' ? '-dark' : ''}.png`,
        ),
        fullPage: true,
      });
      await page.goto('/welcome');
      await expect(page.getByTestId('planner-welcome-identity')).toBeVisible();
      const welcomeLogo = page
        .getByTestId('planner-welcome-identity')
        .getByRole('img', { name: 'TripPrint', exact: true });
      await expect
        .poll(async () => {
          const box = await welcomeLogo.boundingBox();
          return box ? Math.abs(box.height - box.width / ratio) : 100;
        })
        .toBeLessThan(0.5);
      expect((await welcomeLogo.boundingBox())!.width).toBeCloseTo(208, 0);
      if (colorScheme === 'light')
        expect(
          (await page.getByTestId('planner-welcome-symbol').boundingBox())!
            .height,
        ).toBeCloseTo((96 * 216) / 337, 0);
      await page.screenshot({
        path: info.outputPath(
          `figma-welcome-${locale}${colorScheme === 'dark' ? '-dark' : ''}.png`,
        ),
        fullPage: true,
      });
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('/login');
    await expect(page.getByTestId('planner-login-introduction')).toBeVisible();
    await geometry(page, 2, 'figma-login-large', info);
    await page.screenshot({
      path: info.outputPath(`figma-login-large-${locale}.png`),
      fullPage: true,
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
