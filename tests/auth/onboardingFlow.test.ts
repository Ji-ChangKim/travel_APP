import assert from 'node:assert/strict';
import { test } from 'node:test';
import { socialCancellation } from '../../apps/mobile/src/features/auth/model/socialCancellation';
import {
  authReturn,
  authReturnPath,
  storedAuthReturn,
} from '../../apps/mobile/src/features/auth/model/authReturn';
import { withinStartupDeadline } from '../../apps/mobile/src/features/startup/model/startupDeadline';

test('Google 취소는 허용한 복귀 주소에서만 기본 로그인으로 분리한다', () => {
  const redirect = 'travelapp://auth/callback';
  assert.equal(
    socialCancellation(`${redirect}?error=cancelled`, redirect),
    true,
  );
  assert.equal(
    socialCancellation(`${redirect}?error=access_denied`, redirect),
    true,
  );
  assert.equal(
    socialCancellation(
      'https://elsewhere.test/auth/callback?error=cancelled',
      redirect,
    ),
    false,
  );
  assert.equal(
    socialCancellation(`${redirect}?error=invalid_state`, redirect),
    false,
  );
});
test('인증을 거쳐 여행 날짜·의도·대상을 보존하고 임의 URL은 제외한다', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const context = { localDate: '2026-11-04', intentKey: 'scan', targetRef: id };
  const value = authReturn('trip', undefined, id, context);
  assert.deepEqual(authReturnPath(value), {
    pathname: `/trips/${id}`,
    params: context,
  });
  assert.deepEqual(
    storedAuthReturn(JSON.stringify({ ...value, savedAt: 100 }), 101),
    value,
  );
  assert.deepEqual(
    authReturn('trip', undefined, id, {
      localDate: 'invalid',
      intentKey: 'https://evil.test',
      targetRef: 'not-a-uuid',
    }),
    { next: 'trip', tripId: id },
  );
});
test('시작 확인은 10초 뒤 실패하고 늦은 완료를 새 성공으로 반환하지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let resolve!: (value: string) => void;
  const pending = withinStartupDeadline(
    new Promise<string>((done) => {
      resolve = done;
    }),
  );
  const rejected = assert.rejects(pending, /STARTUP_TIMEOUT/);
  t.mock.timers.tick(10000);
  await rejected;
  resolve('late');
  await assert.rejects(pending, /STARTUP_TIMEOUT/);
});
