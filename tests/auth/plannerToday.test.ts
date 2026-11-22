import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { WorkspaceSnapshot } from '@wherego/domain';
import { newTrip } from '@wherego/validation';
import { selectPlannerInitialDay } from '../../apps/mobile/src/features/travel-planner/model/plannerToday';

function fixture(
  timezone = 'Asia/Seoul',
  startDate = '2026-11-19',
  endDate = '2026-11-21',
): WorkspaceSnapshot {
  return newTrip(
    {
      title: '현지 날짜 검수',
      country: '직접 입력',
      city: '직접 입력',
      timezone,
      startDate,
      endDate,
    },
    randomUUID(),
    '검수 사용자',
    randomUUID(),
    randomUUID,
  );
}

test('같은 시각에 저장한 Seoul/Tokyo와 Bangkok/UTC의 서로 다른 현지 DAY를 고른다', () => {
  const now = new Date('2026-11-19T15:30:00Z');
  for (const timezone of ['Asia/Seoul', 'Asia/Tokyo']) {
    const snapshot = fixture(timezone);
    assert.deepEqual(selectPlannerInitialDay(snapshot, now), {
      dayId: snapshot.days[1]!.id,
      localToday: '2026-11-20',
      reason: 'today',
      issue: null,
    });
  }
  for (const timezone of ['Asia/Bangkok', 'UTC']) {
    const snapshot = fixture(timezone);
    assert.deepEqual(selectPlannerInitialDay(snapshot, now), {
      dayId: snapshot.days[0]!.id,
      localToday: '2026-11-19',
      reason: 'today',
      issue: null,
    });
  }
});

test('현지 자정 직전과 직후를 분 단위 추정 없이 구분한다', () => {
  const snapshot = fixture();
  assert.equal(
    selectPlannerInitialDay(snapshot, new Date('2026-11-19T14:59:59.999Z'))
      .dayId,
    snapshot.days[0]!.id,
  );
  assert.equal(
    selectPlannerInitialDay(snapshot, new Date('2026-11-19T15:00:00.000Z'))
      .dayId,
    snapshot.days[1]!.id,
  );
});

test('월·연도 경계에도 저장 시간대의 달력 날짜로 선택한다', () => {
  for (const [start, end, instant, localDate] of [
    ['2026-11-30', '2026-12-01', '2026-11-30T15:00:00Z', '2026-12-01'],
    ['2026-12-31', '2027-01-01', '2026-12-31T15:00:00Z', '2027-01-01'],
    ['2028-02-28', '2028-02-29', '2028-02-28T15:00:00Z', '2028-02-29'],
  ]) {
    const snapshot = fixture('Asia/Tokyo', start, end);
    const selection = selectPlannerInitialDay(snapshot, new Date(instant!));
    assert.equal(selection.dayId, snapshot.days[1]!.id);
    assert.equal(selection.localToday, localDate);
    assert.equal(selection.issue, null);
  }
});

test('미래·지난 여행의 기간 밖 날짜는 첫 DAY로 열고 현지 날짜는 구분해 반환한다', () => {
  const snapshot = fixture();
  for (const instant of ['2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z']) {
    const selection = selectPlannerInitialDay(snapshot, new Date(instant));
    assert.equal(selection.dayId, snapshot.days[0]!.id);
    assert.equal(selection.reason, 'first');
    assert.ok(selection.localToday);
    assert.equal(selection.issue, null);
  }
});

test('유효한 마지막 사용 DAY는 오늘이 다른 DAY여도 보존한다', () => {
  const snapshot = fixture();
  for (const instant of ['2026-11-19T15:30:00Z', '2027-01-01T00:00:00Z']) {
    const selection = selectPlannerInitialDay(
      snapshot,
      new Date(instant),
      snapshot.days[2]!.id,
    );
    assert.equal(selection.dayId, snapshot.days[2]!.id);
    assert.equal(selection.reason, 'previous');
    assert.equal(selection.issue, null);
  }
});

test('존재하지 않는 이전 선택은 오늘 또는 첫 DAY로 안전하게 돌아간다', () => {
  const snapshot = fixture();
  assert.equal(
    selectPlannerInitialDay(
      snapshot,
      new Date('2026-11-19T15:30:00Z'),
      randomUUID(),
    ).dayId,
    snapshot.days[1]!.id,
  );
  assert.equal(
    selectPlannerInitialDay(
      snapshot,
      new Date('2027-01-01T00:00:00Z'),
      randomUUID(),
    ).dayId,
    snapshot.days[0]!.id,
  );
});

test('날짜 미정은 오늘 날짜를 만들지 않고 DAY와 마지막 선택을 유지한다', () => {
  const snapshot = fixture();
  snapshot.trip = {
    ...snapshot.trip,
    dateMode: 'undated',
    startDate: '',
    endDate: '',
  };
  snapshot.days = snapshot.days.map((day) => ({ ...day, tripDate: '' }));
  assert.deepEqual(
    selectPlannerInitialDay(snapshot, new Date('2026-11-19T15:30:00Z')),
    {
      dayId: snapshot.days[0]!.id,
      localToday: null,
      reason: 'undated',
      issue: null,
    },
  );
  assert.deepEqual(
    selectPlannerInitialDay(
      snapshot,
      new Date('invalid'),
      snapshot.days[2]!.id,
    ),
    {
      dayId: snapshot.days[2]!.id,
      localToday: null,
      reason: 'previous',
      issue: null,
    },
  );
});

test('이전 고정 날짜 여행은 dateMode가 없어도 현지 오늘을 계산한다', () => {
  const snapshot = fixture();
  delete snapshot.trip.dateMode;
  assert.equal(
    selectPlannerInitialDay(snapshot, new Date('2026-11-19T15:30:00Z')).dayId,
    snapshot.days[1]!.id,
  );
});

test('잘못되거나 빈 시간대는 기기 시간대로 대신 계산하지 않고 문제를 반환한다', () => {
  for (const timezone of ['', 'Not/A_Timezone', ' Asia/Tokyo ']) {
    const snapshot = fixture();
    snapshot.trip.timezone = timezone;
    const selection = selectPlannerInitialDay(
      snapshot,
      new Date('2026-11-19T15:30:00Z'),
    );
    assert.equal(selection.dayId, snapshot.days[0]!.id);
    assert.equal(selection.localToday, null);
    assert.equal(selection.issue, 'invalid-timezone');
  }
});

test('유효하지 않은 시각은 마지막 선택을 유지하고 명시적 문제를 반환한다', () => {
  const snapshot = fixture();
  const selection = selectPlannerInitialDay(
    snapshot,
    new Date('invalid'),
    snapshot.days[2]!.id,
  );
  assert.equal(selection.dayId, snapshot.days[2]!.id);
  assert.equal(selection.issue, 'invalid-now');
  assert.equal(selection.localToday, null);
});

test('빈 날짜·없는 날짜·중복 날짜는 정상 오늘 선택으로 가장하지 않는다', () => {
  for (const change of [
    (snapshot: WorkspaceSnapshot) => {
      snapshot.days[0]!.tripDate = '';
    },
    (snapshot: WorkspaceSnapshot) => {
      snapshot.days[0]!.tripDate = '2026-02-30';
    },
    (snapshot: WorkspaceSnapshot) => {
      snapshot.days[0]!.tripDate = snapshot.days[1]!.tripDate;
    },
  ]) {
    const snapshot = fixture();
    change(snapshot);
    const selection = selectPlannerInitialDay(
      snapshot,
      new Date('2026-11-19T15:30:00Z'),
    );
    assert.equal(selection.dayId, snapshot.days[0]!.id);
    assert.equal(selection.issue, 'invalid-day-date');
    assert.equal(selection.localToday, null);
  }
});

test('DAY가 없으면 ID나 날짜를 새로 만들지 않는다', () => {
  const snapshot = fixture();
  snapshot.days = [];
  assert.deepEqual(
    selectPlannerInitialDay(
      snapshot,
      new Date('2026-11-19T15:30:00Z'),
      randomUUID(),
    ),
    { dayId: '', localToday: null, reason: 'empty', issue: null },
  );
});

test('선택 계산은 원본 여행·방문·DAY의 순서와 입력을 바꾸지 않는다', () => {
  const snapshot = fixture();
  const original = structuredClone(snapshot);
  selectPlannerInitialDay(snapshot, new Date('2026-11-19T15:30:00Z'));
  assert.deepEqual(snapshot, original);
});
