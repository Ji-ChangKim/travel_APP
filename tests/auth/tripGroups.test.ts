import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type {
  PersistedTrip,
  WorkspaceSnapshot,
} from '../../packages/domain/src/index';
import { newTrip } from '../../packages/validation/src/index';
import {
  formatPeriodSummary,
  selectMapTabDay,
} from '../../apps/mobile/src/features/travel-planner/model/plannerDraft';
import { plannerDestinationOptions } from '../../apps/mobile/src/features/travel-planner/model/regionSuggestions';
import {
  groupTrips,
  tripCountdown,
} from '../../apps/mobile/src/features/travel-planner/model/tripGroups';

const trip = (
  id: string,
  startDate: string,
  endDate: string,
  dateMode: PersistedTrip['dateMode'] = 'fixed',
) => ({ id, title: id, startDate, endDate, dateMode }) as PersistedTrip;

test('내 여행은 다가오는·날짜 미정·지난 여행으로 나누고 순서를 정한다', () => {
  const groups = groupTrips(
    [
      trip('late', '2026-12-20', '2026-12-22'),
      trip('past-old', '2026-01-01', '2026-01-03'),
      trip('during', '2026-11-25', '2026-11-28'),
      trip('undated', '', '', 'undated'),
      trip('past-recent', '2026-11-01', '2026-11-03'),
      trip('broken', 'not-a-date', '2026-12-01'),
    ],
    '2026-11-26',
  );
  assert.deepEqual(
    groups.upcoming.map((item) => item.id),
    ['during', 'late'],
  );
  assert.deepEqual(
    groups.undated.map((item) => item.id),
    ['undated', 'broken'],
  );
  assert.deepEqual(
    groups.past.map((item) => item.id),
    ['past-recent', 'past-old'],
  );
});

test('D-day는 출발 전·당일·여행 중을 구분하고 지난·미정 여행은 없다', () => {
  const today = '2026-11-26';
  assert.deepEqual(
    tripCountdown(trip('a', '2026-12-01', '2026-12-03'), today),
    {
      kind: 'before',
      days: 5,
    },
  );
  assert.deepEqual(tripCountdown(trip('b', today, '2026-11-27'), today), {
    kind: 'today',
  });
  assert.deepEqual(
    tripCountdown(trip('c', '2026-11-24', '2026-11-27'), today),
    {
      kind: 'during',
    },
  );
  assert.equal(
    tripCountdown(trip('d', '2026-11-01', '2026-11-02'), today),
    null,
  );
  assert.equal(tripCountdown(trip('e', '', '', 'undated'), today), null);
});

test('여행 만들기 날짜 요약은 확정 날짜의 출발 요일과 박·일 수를 3개 언어로 표시한다', () => {
  assert.equal(
    formatPeriodSummary(
      { dateMode: 'fixed', startDate: '2026-11-29', dayCount: 2 },
      'ko',
    ),
    '일요일 출발 · 1박 2일',
  );
  assert.equal(
    formatPeriodSummary(
      { dateMode: 'fixed', startDate: '2026-11-29', dayCount: 2 },
      'ja',
    ),
    '日曜日出発 · 1泊2日',
  );
  assert.equal(
    formatPeriodSummary(
      { dateMode: 'fixed', startDate: '2026-11-29', dayCount: 2 },
      'en',
    ),
    'Departs Sunday · 1N 2D',
  );
  assert.equal(
    formatPeriodSummary(
      { dateMode: 'fixed', startDate: '2026-11-29', dayCount: 1 },
      'ko',
    ),
    '일요일 출발 · 당일치기',
  );
  assert.equal(
    formatPeriodSummary(
      { dateMode: 'undated', startDate: '', dayCount: 3 },
      'ko',
    ),
    '',
  );
});

test('목적지 목록은 전체 도시를 정렬하고 저장된 도시의 시간대를 유지한다', () => {
  const selected = { country: '일본', city: '오사카', timezone: 'Asia/Tokyo' };
  const options = plannerDestinationOptions('ko', [selected], selected);
  const collator = new Intl.Collator('ko');
  assert.ok(options.length > 5);
  assert.deepEqual(
    options,
    [...options].sort(
      (a, b) =>
        collator.compare(a.country, b.country) ||
        collator.compare(a.city, b.city),
    ),
  );
  assert.ok(options.some((item) => item.timezone === 'Asia/Seoul'));
  const found = options.filter((item) => item.selected);
  assert.equal(found.length, 1);
  assert.equal(found[0]?.timezone, 'Asia/Tokyo');
  assert.ok(found[0]?.aliases?.includes('Osaka'));
});

test('지도 탭은 선택한 DAY의 정렬된 방문 목록과 여행지 정보를 동기화한다', () => {
  const snapshot: WorkspaceSnapshot = newTrip(
    {
      title: '도쿄 3일',
      country: '일본',
      city: '도쿄',
      timezone: 'Asia/Tokyo',
      startDate: '2026-11-25',
      endDate: '2026-11-27',
    },
    randomUUID(),
    '여행자',
    randomUUID(),
    randomUUID,
  );
  const day1 = snapshot.days[0]!;
  const day2 = snapshot.days[1]!;
  snapshot.itinerary = [
    {
      id: randomUUID(),
      dayId: day2.id,
      title: '시부야 스카이',
      type: 'PLACE',
      sortOrder: 2,
      timeSlot: null,
      memo: null,
      address: '시부야',
    },
    {
      id: randomUUID(),
      dayId: day1.id,
      title: '아사쿠사',
      type: 'PLACE',
      sortOrder: 1,
      timeSlot: null,
      memo: null,
      address: '다이토구',
    },
    {
      id: randomUUID(),
      dayId: day2.id,
      title: '메이지 신궁',
      type: 'PLACE',
      sortOrder: 1,
      timeSlot: null,
      memo: null,
      address: '하라주쿠',
    },
  ];
  const selected = selectMapTabDay(
    snapshot,
    day2.id,
    new Date('2026-11-25T00:00:00Z'),
  );
  assert.equal(selected.day?.id, day2.id);
  assert.deepEqual(
    selected.visits.map((visit) => visit.title),
    ['메이지 신궁', '시부야 스카이'],
  );
  assert.equal(selected.destination.city, '도쿄');
});
