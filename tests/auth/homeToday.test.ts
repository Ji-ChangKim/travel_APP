import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { WorkspaceSnapshot } from '@wherego/domain';
import { newTrip } from '@wherego/validation';
import { todayPlan } from '../../apps/mobile/src/features/travel-planner/model/homeToday';

function fixture(): WorkspaceSnapshot {
  return newTrip(
    {
      title: '오사카 3일',
      country: '일본',
      city: '오사카',
      timezone: 'Asia/Tokyo',
      startDate: '2026-11-25',
      endDate: '2026-11-27',
    },
    randomUUID(),
    '검수 사용자',
    randomUUID(),
    randomUUID,
  );
}

function visit(dayId: string, title: string, sortOrder: number) {
  return {
    id: randomUUID(),
    dayId,
    title,
    type: 'PLACE' as const,
    sortOrder,
    timeSlot: null,
    memo: null,
    address: '',
  };
}

test('여행지 날짜로 오늘 DAY와 그날 장소를 순서대로 고른다', () => {
  const snapshot = fixture();
  const day2 = snapshot.days[1]!;
  snapshot.itinerary = [
    visit(day2.id, '도톤보리', 2),
    visit(snapshot.days[0]!.id, '오사카성', 1),
    visit(day2.id, '구로몬 시장', 1),
  ] as WorkspaceSnapshot['itinerary'];
  // 2026-11-26 09:00 도쿄 = 00:00 UTC
  const plan = todayPlan(snapshot, new Date('2026-11-26T00:00:00Z'));
  assert.equal(plan?.day.id, day2.id);
  assert.equal(plan?.totalDays, 3);
  assert.deepEqual(
    plan?.visits.map((item) => item.title),
    ['구로몬 시장', '도톤보리'],
  );
});

test('여행 기간 밖이거나 날짜 미정이면 오늘 카드가 없다', () => {
  const snapshot = fixture();
  assert.equal(todayPlan(snapshot, new Date('2026-12-01T00:00:00Z')), null);
  const undated = {
    ...snapshot,
    trip: { ...snapshot.trip, dateMode: 'undated' as const },
  };
  assert.equal(todayPlan(undated, new Date('2026-11-26T00:00:00Z')), null);
});
