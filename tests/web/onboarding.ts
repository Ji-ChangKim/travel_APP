import { expect, type Page } from '@playwright/test';

// 로그인 뒤 온보딩(약관 동의 → 프로필 생성)을 실제 화면 조작으로 마친다.
// 이미 동의했거나 닉네임이 있는 계정은 해당 단계가 나오지 않으므로 건너뛴다.
export async function completeOnboarding(
  page: Page,
  nickname = '테스트여행자',
): Promise<void> {
  await page
    .waitForURL(/\/(consent|profile-setup)(\?|$)/, { timeout: 10000 })
    .catch(() => undefined);
  if (/\/consent(\?|$)/.test(new URL(page.url()).pathname)) {
    await page
      .getByTestId('onboarding-consent')
      .getByRole('checkbox')
      .first()
      .click();
    await page
      .getByRole('button', {
        name: /동의하고 계속하기|Agree and continue|同意して続ける/,
      })
      .click();
    await page
      .waitForURL((url) => !url.pathname.startsWith('/consent'), {
        timeout: 10000,
      })
      .catch(() => undefined);
  }
  if (new URL(page.url()).pathname.startsWith('/profile-setup')) {
    const field = page.getByRole('textbox', {
      name: /닉네임|Nickname|ニックネーム/,
    });
    await expect(field).toBeVisible();
    await field.fill(nickname);
    await page
      .getByRole('button', {
        name: /트립프린트 시작하기|Start TripPrint|TripPrintをはじめる/,
      })
      .click();
    await page.waitForURL((url) => !url.pathname.startsWith('/profile-setup'), {
      timeout: 15000,
    });
  }
}
