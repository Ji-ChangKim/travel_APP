import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { newTrip } from '@wherego/validation';
import {
  publicationIssue,
  togglePublicationDay,
} from '../../apps/mobile/src/features/workspace/community/model/publication';

const base = newTrip(
  {
    title: '계획 복사 검증',
    country: '일본',
    city: '오사카',
    startDate: '2026-11-10',
    endDate: '2026-11-12',
    timezone: 'Asia/Tokyo',
  },
  randomUUID(),
  '검증',
  randomUUID(),
  randomUUID,
);

test('DAY 전체 선택·해제는 다른 DAY와 사진·비용 선택을 대신 변경하지 않는다', () => {
  const a = randomUUID();
  const b = randomUUID();
  const c = randomUUID();
  assert.equal(togglePublicationDay(`${a},${c}`, [a, b]), `${a},${c},${b}`);
  assert.equal(togglePublicationDay(`${a},${b},${c}`, [a, b]), c);
  assert.equal(togglePublicationDay(c, []), c);
});

test('DAY 일괄 선택은 이미 삭제된 공개 선택을 숨겨 검증을 통과시키지 않는다', () => {
  const staleId = randomUUID();
  const selected = togglePublicationDay(staleId, [randomUUID()]);
  assert.match(
    publicationIssue(base, { kind: 'plan', scheduleIds: selected }),
    /삭제되었거나/,
  );
});
