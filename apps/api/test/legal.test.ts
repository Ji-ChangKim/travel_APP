import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app';
import type { ApiEnvironment } from '../src/shared/types';

const bindings = {
  AUTH_SECRET: '0123456789abcdef0123456789abcdef',
  ALLOWED_ORIGINS: 'http://localhost:8081',
} as unknown as ApiEnvironment['Bindings'];

test('공개 약관·개인정보·계정삭제 HTML 엔드포인트는 로그인 없이 200과 한·영·일 본문을 반환한다', async () => {
  const app = createApp();

  const privacyKo = await app.request(
    'http://localhost/public/legal/privacy',
    { method: 'GET' },
    bindings,
  );
  assert.equal(privacyKo.status, 200);
  assert.match(privacyKo.headers.get('content-type') || '', /text\/html/);
  const privacyHtml = await privacyKo.text();
  assert.match(privacyHtml, /개인정보 처리방침/);
  assert.match(privacyHtml, /account-delete-v1/);
  assert.match(privacyHtml, /2026-12-11/);

  const termsEn = await app.request(
    'http://localhost/public/legal/terms?lang=en',
    { method: 'GET' },
    bindings,
  );
  assert.equal(termsEn.status, 200);
  assert.match(await termsEn.text(), /Terms of Service/);

  const deletionJa = await app.request(
    'http://localhost/public/legal/account-deletion?lang=ja',
    { method: 'GET' },
    bindings,
  );
  assert.equal(deletionJa.status, 200);
  assert.match(await deletionJa.text(), /アカウントおよびデータ削除のご案内/);
});
