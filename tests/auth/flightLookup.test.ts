import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flightLookupQuerySchema } from '@wherego/validation';

test('출발일은 실제 달력 날짜여야 하며 편명은 공백·대소문자만 정규화한다', () => {
  // 임의의 기본 항공사나 날짜를 만들어 유효하지 않은 입력을 통과시키지 않는다.
  assert.deepEqual(
    flightLookupQuerySchema.parse({ number: 'ke 123', date: '2026-11-01' }),
    { number: 'KE123', date: '2026-11-01' },
  );
  assert.equal(
    flightLookupQuerySchema.safeParse({
      number: '../KE123',
      date: '2026-11-01',
    }).success,
    false,
  );
  assert.equal(
    flightLookupQuerySchema.safeParse({ number: 'KE123', date: '2026-02-30' })
      .success,
    false,
  );
});
