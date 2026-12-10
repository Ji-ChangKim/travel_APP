import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type {
  DayConditions,
  WorkspaceSchedule,
  WorkspaceSnapshot,
  TravelLeg,
  TransitReview,
} from '@wherego/domain';
import { reviewedTravelLegs, travelReviewBasis } from '@wherego/domain';
import {
  newTrip,
  transform,
  workspaceCommandSchema,
  WorkspaceModelError,
  transitReviewSchema,
} from '@wherego/validation';
import {
  dayConditionsSchema,
  plannerSaveSchema,
  plannerTripSchema,
  type PlannerSaveInput,
} from '../../packages/validation/src/planner';
import {
  applyPeriod,
  assignPlannerCity,
  moveVisit,
  periodRemovesInput,
  plannerInput,
  tripPeriodText,
} from '../../apps/mobile/src/features/travel-planner/model/plannerDraft';

function fixture(): WorkspaceSnapshot {
  return newTrip(
    {
      title: '직접 입력한 여행',
      country: '직접 입력한 국가',
      city: '직접 입력한 지역',
      timezone: 'Asia/Seoul',
      startDate: '2026-11-01',
      endDate: '2026-11-02',
    },
    randomUUID(),
    '검수 사용자',
    randomUUID(),
    randomUUID,
  );
}

function visit(
  dayId: string,
  fields: Partial<WorkspaceSchedule> = {},
): WorkspaceSchedule {
  return {
    id: randomUUID(),
    dayId,
    title: '같은 장소',
    type: 'PLACE',
    sortOrder: 1,
    timeSlot: null,
    memo: null,
    address: '',
    location: null,
    durationMinutes: null,
    ...fields,
  };
}

function conditions(fields: Partial<DayConditions> = {}): DayConditions {
  return {
    departure: '',
    departureTime: '',
    returnPlace: '',
    returnTime: '',
    oneWay: false,
    walkSegmentLimitMinutes: null,
    walkDayLimitMinutes: null,
    memo: '',
    ...fields,
  };
}

function save(
  snapshot: WorkspaceSnapshot,
  input: PlannerSaveInput = plannerInput(snapshot),
) {
  return transform(
    snapshot,
    workspaceCommandSchema.parse({ operation: 'planner.save', input }),
    randomUUID,
  );
}

test('추가한 도시와 DAY 배정을 함께 저장하고 재사용하며 잘못된 도시 연결은 거부한다', () => {
  const original = fixture();
  const secondDay = original.days[1]!.id;
  const region = { city: '삿포로', country: '일본', timezone: 'Asia/Tokyo' };
  const draft = assignPlannerCity(original, secondDay, region, randomUUID);
  const saved = save(original, plannerInput(draft)).snapshot;
  assert.equal(saved.trip.destinations?.length, 2);
  assert.equal(saved.days[1]?.destinationId, saved.trip.destinations?.[1]?.id);
  assert.equal(saved.days[0]?.destinationId, saved.trip.destinations?.[0]?.id);
  const reused = assignPlannerCity(
    saved,
    saved.days[0]!.id,
    region,
    randomUUID,
  );
  assert.equal(reused.trip.destinations?.length, 2);
  const legacy = plannerInput(saved);
  delete legacy.trip.destinations;
  legacy.days.forEach((day) => delete day.destinationId);
  const resaved = save(saved, legacy).snapshot;
  assert.deepEqual(resaved.trip.destinations, saved.trip.destinations);
  assert.equal(resaved.days[1]?.destinationId, saved.days[1]?.destinationId);
  const invalid = plannerInput(reused);
  invalid.days[0]!.destinationId = randomUUID();
  assert.equal(plannerSaveSchema.safeParse(invalid).success, false);
});

function rejectsPolicy(
  action: () => unknown,
  code: WorkspaceModelError['code'],
) {
  assert.throws(
    action,
    (error) => error instanceof WorkspaceModelError && error.code === code,
  );
}

function withLinkedRecords(): WorkspaceSnapshot {
  const snapshot = fixture();
  const day = snapshot.days[0]!;
  const item = visit(day.id);
  const mediaId = randomUUID();
  snapshot.itinerary = [item];
  snapshot.media = [
    {
      id: mediaId,
      path: `${snapshot.trip.id}/${mediaId}.jpg`,
      purpose: 'receipt',
      scheduleId: item.id,
    },
  ];
  snapshot.receipts = [
    {
      id: randomUUID(),
      scheduleId: item.id,
      mediaId,
      merchant: '사용자 입력 상호',
      date: day.tripDate,
      amount: '1200',
      currency: 'KRW',
      details: '사용자 입력 품목',
      keepPhoto: true,
    },
  ];
  snapshot.expenses = [
    {
      id: randomUUID(),
      scheduleId: item.id,
      dayId: day.id,
      title: '사용자 입력 지출',
      amount: '1200',
      currency: 'KRW',
      isActual: true,
      category: 'food',
      source: 'receipt',
    },
  ];
  snapshot.checklists = [
    { id: randomUUID(), title: '직접 적은 준비물', isCompleted: false },
  ];
  snapshot.members.push({
    memberId: randomUUID(),
    userId: randomUUID(),
    nickname: '다른 검수 사용자',
    role: 'viewer',
    isMe: false,
  });
  snapshot.invites = [
    {
      id: randomUUID(),
      role: 'viewer',
      expiresAt: '2026-12-01T00:00:00Z',
      revokedAt: null,
      usedAt: null,
    },
  ];
  snapshot.postId = randomUUID();
  return snapshot;
}

test('날짜 미정은 1일과 30일 모두 빈 날짜로 보존하고 임의 기간을 표시하지 않는다', () => {
  for (const dayCount of [1, 30]) {
    const changed = applyPeriod(
      fixture(),
      { dateMode: 'undated', startDate: '', endDate: '', dayCount },
      randomUUID,
    );
    const input = plannerInput(changed);
    assert.equal(input.trip.dateMode, 'undated');
    assert.equal(input.trip.startDate, '');
    assert.equal(input.trip.endDate, '');
    assert.equal(input.days.length, dayCount);
    assert.ok(input.days.every((day) => day.tripDate === ''));
    assert.equal(tripPeriodText(changed.trip, 'ko-KR'), '');
    assert.equal(plannerSaveSchema.safeParse(input).success, true);
  }
});

test('날짜 확정은 시작·종료일을 포함해 1일과 30일을 허용하고 31일·역전을 거절한다', () => {
  const trip = plannerInput(fixture()).trip;
  for (const [startDate, endDate, dayCount, expected] of [
    ['2026-11-01', '2026-11-01', 1, true],
    ['2026-11-01', '2026-11-30', 30, true],
    ['2026-11-01', '2026-12-01', 31, false],
    ['2026-11-02', '2026-11-01', 1, false],
    ['2026-11-01', '2026-11-03', 2, false],
  ] as const) {
    assert.equal(
      plannerTripSchema.safeParse({
        ...trip,
        dateMode: 'fixed',
        startDate,
        endDate,
        dayCount,
      }).success,
      expected,
    );
  }
});

test('날짜 미정과 확정의 혼합·일수 범위·실제 달력 오류를 거절한다', () => {
  const trip = plannerInput(fixture()).trip;
  for (const value of [
    { ...trip, dateMode: 'undated', dayCount: 2 },
    { ...trip, dateMode: 'undated', startDate: '', endDate: '', dayCount: 0 },
    { ...trip, dateMode: 'undated', startDate: '', endDate: '', dayCount: 31 },
    {
      ...trip,
      dateMode: 'fixed',
      startDate: '2026-02-29',
      endDate: '2026-03-01',
      dayCount: 1,
    },
    {
      ...trip,
      dateMode: 'fixed',
      startDate: '2026-11-01',
      endDate: '',
      dayCount: 1,
    },
  ])
    assert.equal(plannerTripSchema.safeParse(value).success, false);
});

test('불완전한 확정 날짜는 예외로 중단하지 않고 입력 검증 실패로 반환한다', () => {
  const input = plannerInput(fixture());
  input.trip.startDate = '';
  let accepted = true;
  assert.doesNotThrow(() => {
    accepted = plannerSaveSchema.safeParse(input).success;
  });
  assert.equal(accepted, false);
});

test('날짜를 옮기거나 날짜 미정을 확정해도 같은 DAY의 ID·메모·조건·방문을 유지한다', () => {
  const snapshot = fixture();
  snapshot.days[0]!.conditions = conditions({
    memo: '첫날에 남긴 메모',
    walkDayLimitMinutes: 0,
  });
  snapshot.itinerary = [visit(snapshot.days[1]!.id)];
  const original = structuredClone(snapshot);
  const undated = applyPeriod(
    snapshot,
    { dateMode: 'undated', startDate: '', endDate: '', dayCount: 2 },
    randomUUID,
  );
  const fixed = applyPeriod(
    undated,
    {
      dateMode: 'fixed',
      startDate: '2026-12-10',
      endDate: '2026-12-11',
      dayCount: 2,
    },
    randomUUID,
  );
  assert.deepEqual(
    fixed.days.map((day) => day.id),
    original.days.map((day) => day.id),
  );
  assert.deepEqual(fixed.days[0]!.conditions, original.days[0]!.conditions);
  assert.deepEqual(fixed.itinerary, original.itinerary);
  assert.deepEqual(
    fixed.days.map((day) => day.tripDate),
    ['2026-12-10', '2026-12-11'],
  );
  assert.deepEqual(snapshot, original);
});

test('기간 확장은 기존 DAY ID를 보존하고 새 DAY마다 다른 UUID를 만든다', () => {
  const snapshot = fixture();
  const changed = applyPeriod(
    snapshot,
    {
      dateMode: 'fixed',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      dayCount: 30,
    },
    randomUUID,
  );
  assert.deepEqual(
    changed.days.slice(0, 2).map((day) => day.id),
    snapshot.days.map((day) => day.id),
  );
  assert.equal(new Set(changed.days.map((day) => day.id)).size, 30);
  assert.deepEqual(
    changed.days.map((day) => day.dayNumber),
    Array.from({ length: 30 }, (_, index) => index + 1),
  );
});

test('기간 축소 전 방문뿐 아니라 하루 메모·출발·귀환·걷기 조건을 사용자 입력으로 감지한다', () => {
  const empty = fixture();
  assert.equal(periodRemovesInput(empty, 1), false);
  const withVisit = fixture();
  withVisit.itinerary = [visit(withVisit.days[1]!.id)];
  assert.equal(periodRemovesInput(withVisit, 1), true);
  for (const dayInput of [
    { planTitle: '둘째 날 이름' },
    { planConcept: '둘째 날에 적은 내용' },
    { conditions: conditions({ memo: '하루 메모만 있음' }) },
    { conditions: conditions({ departure: '직접 입력한 출발 장소' }) },
    { conditions: conditions({ returnTime: '23:59' }) },
    { conditions: conditions({ walkSegmentLimitMinutes: 0 }) },
  ]) {
    const snapshot = fixture();
    Object.assign(snapshot.days[1]!, dayInput);
    assert.equal(periodRemovesInput(snapshot, 1), true);
    assert.equal(periodRemovesInput(snapshot, 2), false);
  }
});

test('걷기·체류의 0분과 미입력 null은 서로 다른 값으로 검증·반영된다', () => {
  const snapshot = fixture();
  snapshot.days[0]!.conditions = conditions({
    walkSegmentLimitMinutes: 0,
    walkDayLimitMinutes: null,
  });
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id, { durationMinutes: 0 }),
    visit(snapshot.days[0]!.id, { durationMinutes: null, sortOrder: 2 }),
  ];
  const result = save(snapshot).snapshot;
  assert.equal(result.days[0]!.conditions!.walkSegmentLimitMinutes, 0);
  assert.equal(result.days[0]!.conditions!.walkDayLimitMinutes, null);
  assert.equal(result.itinerary[0]!.durationMinutes, 0);
  assert.equal(result.itinerary[1]!.durationMinutes, null);
});

test('planner.save 한 명령은 편집한 일정만 반영하고 비용·영수증·사진·멤버·공개 상태를 보존한다', () => {
  const snapshot = withLinkedRecords();
  const original = structuredClone(snapshot);
  const input = plannerInput(snapshot);
  input.trip.title = '바꾼 여행 이름';
  input.itinerary[0]!.title = '바꾼 계획 장소 이름';
  input.itinerary[0]!.memo = '일정 편집 메모';
  const result = save(snapshot, input).snapshot;
  assert.equal(result.trip.title, input.trip.title);
  assert.equal(result.itinerary[0]!.memo, '일정 편집 메모');
  for (const field of [
    'expenses',
    'receipts',
    'media',
    'members',
    'checklists',
    'invites',
    'postId',
  ] as const)
    assert.deepEqual(result[field], original[field], field);
  assert.equal(result.trip.ownerId, original.trip.ownerId);
  assert.equal(result.trip.id, original.trip.id);
  assert.deepEqual(snapshot, original);
});

test('영수증·사진·비용이 연결된 방문은 planner.save로 삭제하지 못한다', () => {
  for (const protectedField of ['receipts', 'media', 'expenses'] as const) {
    const snapshot = withLinkedRecords();
    for (const field of ['receipts', 'media', 'expenses'] as const)
      if (field !== protectedField) snapshot[field] = [];
    const input = plannerInput(snapshot);
    input.itinerary = [];
    rejectsPolicy(() => save(snapshot, input), 'VALIDATION_FAILED');
  }
});

test('입력에서 생략한 기존 방문의 항공편·공유용 설명은 저장본에서 보존한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id, {
      type: 'TRANSPORT',
      flight: { number: 'KE123', departure: 'ICN', arrival: 'NRT' },
      planContent: { description: '사용자가 따로 작성한 공유용 설명' },
    }),
  ];
  const input = plannerInput(snapshot);
  delete input.itinerary[0]!.flight;
  delete input.itinerary[0]!.planContent;
  const result = save(snapshot, input).snapshot;
  assert.deepEqual(result.itinerary[0]!.flight, snapshot.itinerary[0]!.flight);
  assert.deepEqual(
    result.itinerary[0]!.planContent,
    snapshot.itinerary[0]!.planContent,
  );
});

test('비용에 연결된 DAY는 방문이 없어도 기간 축소로 삭제하지 못한다', () => {
  const snapshot = fixture();
  snapshot.expenses = [
    {
      id: randomUUID(),
      dayId: snapshot.days[1]!.id,
      scheduleId: null,
      title: 'DAY 연결 지출',
      amount: '500',
      currency: 'KRW',
      isActual: true,
      category: 'etc',
      source: 'manual',
    },
  ];
  const shortened = applyPeriod(
    snapshot,
    {
      dateMode: 'fixed',
      startDate: '2026-11-01',
      endDate: '2026-11-01',
      dayCount: 1,
    },
    randomUUID,
  );
  rejectsPolicy(
    () => save(snapshot, plannerInput(shortened)),
    'VALIDATION_FAILED',
  );
});

test('확정 영수증의 방문을 다른 결제일로 옮기는 일괄 저장은 거절한다', () => {
  const snapshot = withLinkedRecords();
  const input = plannerInput(snapshot);
  input.itinerary[0]!.dayId = input.days[1]!.id;
  rejectsPolicy(() => save(snapshot, input), 'VALIDATION_FAILED');
});

test('DAY ID를 유지해도 영수증 결제일과 다른 날짜로 바꾸는 일괄 저장은 거절한다', () => {
  const snapshot = withLinkedRecords();
  const moved = applyPeriod(
    snapshot,
    {
      dateMode: 'fixed',
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      dayCount: 2,
    },
    randomUUID,
  );
  rejectsPolicy(() => save(snapshot, plannerInput(moved)), 'VALIDATION_FAILED');
});

test('전체 계획 저장은 owner만 허용하고 viewer·editor·보관 여행은 거절한다', () => {
  const snapshot = fixture();
  assert.doesNotThrow(() => save(snapshot));
  for (const myRole of ['viewer', 'editor'] as const)
    rejectsPolicy(() => save({ ...snapshot, myRole }), 'ROLE_FORBIDDEN');
  rejectsPolicy(
    () => save({ ...snapshot, trip: { ...snapshot.trip, status: 'ARCHIVED' } }),
    'TRIP_ARCHIVED',
  );
});

test('같은 장소에 다시 방문할 때는 서로 다른 방문 UUID로 둘 다 보존한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id),
    visit(snapshot.days[1]!.id),
  ];
  const result = save(snapshot).snapshot;
  assert.equal(result.itinerary.length, 2);
  assert.notEqual(result.itinerary[0]!.id, result.itinerary[1]!.id);
  assert.equal(result.itinerary[0]!.title, result.itinerary[1]!.title);
});

test('DAY와 방문의 중복 UUID·다른 여행 DAY 참조·날짜/일차 불일치를 거절한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id),
    visit(snapshot.days[1]!.id),
  ];
  const invalid = [
    (input: PlannerSaveInput) => {
      input.days[1]!.id = input.days[0]!.id;
    },
    (input: PlannerSaveInput) => {
      input.days[1]!.id = 'not-a-uuid';
    },
    (input: PlannerSaveInput) => {
      input.itinerary[1]!.id = input.itinerary[0]!.id;
    },
    (input: PlannerSaveInput) => {
      input.itinerary[0]!.dayId = randomUUID();
    },
    (input: PlannerSaveInput) => {
      input.days[1]!.dayNumber = 1;
    },
    (input: PlannerSaveInput) => {
      input.days[1]!.tripDate = '2026-11-03';
    },
    (input: PlannerSaveInput) => {
      input.days.pop();
    },
  ];
  for (const change of invalid) {
    const input = plannerInput(snapshot);
    change(input);
    assert.equal(plannerSaveSchema.safeParse(input).success, false);
  }
});

test('한 DAY의 20개 방문을 허용하고 21개는 거절한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = Array.from({ length: 20 }, (_, index) =>
    visit(snapshot.days[0]!.id, { sortOrder: index + 1 }),
  );
  assert.equal(
    plannerSaveSchema.safeParse(plannerInput(snapshot)).success,
    true,
  );
  const input = plannerInput(snapshot);
  input.itinerary.push({ ...visit(snapshot.days[0]!.id, { sortOrder: 21 }) });
  assert.equal(plannerSaveSchema.safeParse(input).success, false);
});

test('시각은 빈 값·00:00·23:59만 허용하고 걷기·체류는 0~1440 정수 또는 null을 받는다', () => {
  for (const time of ['', '00:00', '23:59'])
    assert.equal(
      dayConditionsSchema.safeParse(
        conditions({ departureTime: time, returnTime: time }),
      ).success,
      true,
    );
  for (const time of ['24:00', '9:00', '12:60', '01:01:01'])
    assert.equal(
      dayConditionsSchema.safeParse(conditions({ departureTime: time }))
        .success,
      false,
    );
  for (const minutes of [null, 0, 1440])
    assert.equal(
      dayConditionsSchema.safeParse(
        conditions({ walkDayLimitMinutes: minutes }),
      ).success,
      true,
    );
  for (const minutes of [-1, 1441, 1.5, Number.POSITIVE_INFINITY]) {
    assert.equal(
      dayConditionsSchema.safeParse(
        conditions({ walkSegmentLimitMinutes: minutes }),
      ).success,
      false,
    );
    const snapshot = fixture();
    snapshot.itinerary = [visit(snapshot.days[0]!.id)];
    const input = plannerInput(snapshot);
    input.itinerary[0]!.durationMinutes = minutes;
    assert.equal(plannerSaveSchema.safeParse(input).success, false);
  }
});

test('주소 300자·장소/하루 메모 500자를 허용하고 초과한 입력을 거절한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id, {
      address: '가'.repeat(300),
      memo: '나'.repeat(500),
    }),
  ];
  snapshot.days[0]!.conditions = conditions({ memo: '다'.repeat(500) });
  assert.equal(
    plannerSaveSchema.safeParse(plannerInput(snapshot)).success,
    true,
  );
  for (const change of [
    (input: PlannerSaveInput) => {
      input.itinerary[0]!.address += '가';
    },
    (input: PlannerSaveInput) => {
      input.itinerary[0]!.memo += '나';
    },
    (input: PlannerSaveInput) => {
      input.days[0]!.conditions!.memo += '다';
    },
  ]) {
    const input = plannerInput(snapshot);
    change(input);
    assert.equal(plannerSaveSchema.safeParse(input).success, false);
  }
});

test('화면에서 한 글자로 보이는 이모지도 제목·장소·메모의 문자 수 기준을 따른다', () => {
  const snapshot = fixture();
  snapshot.trip.title = '😀'.repeat(40);
  snapshot.itinerary = [
    visit(snapshot.days[0]!.id, {
      title: '😀'.repeat(100),
      memo: '😀'.repeat(500),
    }),
  ];
  const input = {
    trip: {
      title: snapshot.trip.title,
      country: snapshot.trip.country,
      city: snapshot.trip.city,
      timezone: snapshot.trip.timezone,
      dateMode: 'fixed',
      dayCount: 2,
      startDate: snapshot.trip.startDate,
      endDate: snapshot.trip.endDate,
    },
    days: snapshot.days,
    itinerary: snapshot.itinerary,
  };
  assert.equal(plannerSaveSchema.safeParse(input).success, true);
});

test('일정 저장 명령으로 비용·영수증·멤버·소유자를 새 값으로 주입하지 못한다', () => {
  const input = plannerInput(fixture());
  for (const [field, value] of [
    ['expenses', []],
    ['receipts', []],
    ['members', []],
    ['ownerId', randomUUID()],
  ] as const)
    assert.equal(
      plannerSaveSchema.safeParse({ ...input, [field]: value }).success,
      false,
    );
  assert.equal(
    plannerSaveSchema.safeParse({
      ...input,
      trip: { ...input.trip, ownerId: randomUUID() },
    }).success,
    false,
  );
});

test('일정 항목도 정의되지 않은 속성을 허용하지 않아야 한다', () => {
  const snapshot = fixture();
  snapshot.itinerary = [visit(snapshot.days[0]!.id)];
  const input = plannerInput(snapshot);
  const candidate = {
    ...input,
    itinerary: [
      { ...input.itinerary[0], privateUploadPath: 'unapproved-property' },
    ],
  };
  assert.equal(plannerSaveSchema.safeParse(candidate).success, false);
});

test('순서를 바꿔도 방문 ID·날짜·원문과 다른 DAY의 항목을 유지한다', () => {
  const snapshot = fixture();
  const first = visit(snapshot.days[0]!.id, {
    sortOrder: 1,
    title: '첫 번째 원문',
  });
  const second = visit(snapshot.days[0]!.id, {
    sortOrder: 2,
    title: '두 번째 원문',
  });
  const otherDay = visit(snapshot.days[1]!.id);
  snapshot.itinerary = [first, second, otherDay];
  const original = structuredClone(snapshot);
  const result = moveVisit(snapshot, second.id, -1);
  const ordered = result.itinerary
    .filter((item) => item.dayId === first.dayId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  assert.deepEqual(
    ordered.map((item) => item.id),
    [second.id, first.id],
  );
  assert.deepEqual(
    result.itinerary.find((item) => item.id === otherDay.id),
    otherDay,
  );
  assert.deepEqual(result.days, snapshot.days);
  assert.deepEqual(snapshot, original);
});

function reviewFixture(): WorkspaceSnapshot {
  const snapshot = fixture();
  const day = snapshot.days[0]!;
  snapshot.itinerary = [
    visit(day.id, {
      title: '출발 장소 원문',
      timeSlot: '09:00',
      durationMinutes: 0,
      location: { latitude: 35, longitude: 135 },
      sortOrder: 1,
    }),
    visit(day.id, {
      title: '도착 장소 원문',
      timeSlot: '09:30',
      durationMinutes: null,
      sortOrder: 2,
    }),
    visit(day.id, { title: '그다음 장소 원문', sortOrder: 3 }),
    visit(snapshot.days[1]!.id, { title: '다른 DAY의 장소' }),
  ];
  const leg: TravelLeg = {
    dayId: day.id,
    fromScheduleId: snapshot.itinerary[0]!.id,
    toScheduleId: snapshot.itinerary[1]!.id,
    mode: 'TRANSIT',
  };
  leg.review = {
    status: 'sourceChecked',
    sourceUrl: '',
    sourceLabel: '사용자가 직접 확인한 안내',
    travelMinutes: 0,
    walkingMinutes: null,
    waitingMinutes: 0,
    transferMinutes: null,
    departureTime: '09:00',
    arrivalTime: '09:30',
    arrivalDayOffset: 0,
    checkedAt: '2026-10-31T08:00:00Z',
    forDate: day.tripDate,
    basis: travelReviewBasis(snapshot, leg),
    memo: '직접 남긴 출처 메모',
  };
  snapshot.travelLegs = [leg];
  return snapshot;
}

test('출처 URL을 가진 미확인 이동 정보가 자동으로 확인 상태로 바뀌지 않는다', () => {
  const snapshot = reviewFixture();
  snapshot.travelLegs![0]!.review = {
    ...snapshot.travelLegs![0]!.review!,
    status: 'unchecked',
    checkedAt: null,
    sourceUrl: 'https://source.example.invalid/info',
  };
  const result = reviewedTravelLegs(snapshot);
  assert.equal(result[0]!.review!.status, 'unchecked');
  assert.equal(result[0]!.review!.checkedAt, null);
});

test('출처 확인은 사용자 확인 기록이며 방문 인증·운행 보장 상태를 받지 않는다', () => {
  const snapshot = reviewFixture();
  const review = snapshot.travelLegs![0]!.review!;
  assert.equal(transitReviewSchema.safeParse(review).success, true);
  assert.equal(
    transitReviewSchema.safeParse({ ...review, status: 'visitVerified' })
      .success,
    false,
  );
  assert.equal(
    transitReviewSchema.safeParse({ ...review, serviceGuaranteed: true })
      .success,
    false,
  );
  assert.equal(
    transitReviewSchema.safeParse({ ...review, checkedAt: null }).success,
    false,
  );
  assert.equal(
    transitReviewSchema.safeParse({ ...review, sourceLabel: '' }).success,
    false,
  );
  assert.equal(
    transitReviewSchema.safeParse({ ...review, forDate: '' }).success,
    false,
  );
});

test('변경 없는 확인값과 관련 없는 여행 제목·개인 메모·다른 DAY 변경은 확인 상태를 유지한다', () => {
  const snapshot = reviewFixture();
  const originalBasis = snapshot.travelLegs![0]!.review!.basis;
  snapshot.trip.title = '여행 제목만 수정';
  snapshot.itinerary[0]!.memo = '이동과 관계없는 개인 메모';
  snapshot.itinerary[3]!.title = '다른 DAY에서 바꾼 이름';
  assert.equal(
    travelReviewBasis(snapshot, snapshot.travelLegs![0]!),
    originalBasis,
  );
  assert.equal(
    reviewedTravelLegs(snapshot)[0]!.review!.status,
    'sourceChecked',
  );
});

test('이용 날짜·이동 조건·출발/도착의 이름·주소·위치·시각·체류·수단 변경은 재확인이 필요하다', () => {
  const changes: ((snapshot: WorkspaceSnapshot) => void)[] = [
    (snapshot) => {
      snapshot.days[0]!.tripDate = '2026-11-03';
    },
    (snapshot) => {
      snapshot.days[0]!.conditions = conditions({ departureTime: '10:00' });
    },
    (snapshot) => {
      snapshot.days[0]!.conditions = conditions({
        returnPlace: '다른 귀환 장소',
      });
    },
    (snapshot) => {
      snapshot.days[0]!.conditions = conditions({ walkSegmentLimitMinutes: 0 });
    },
    (snapshot) => {
      snapshot.itinerary[0]!.title = '다른 출발 장소 원문';
    },
    (snapshot) => {
      snapshot.itinerary[1]!.address = '직접 확인한 새 주소';
    },
    (snapshot) => {
      snapshot.itinerary[0]!.location = { latitude: 35.1, longitude: 135 };
    },
    (snapshot) => {
      snapshot.itinerary[1]!.timeSlot = '10:30';
    },
    (snapshot) => {
      snapshot.itinerary[1]!.durationMinutes = 0;
    },
    (snapshot) => {
      snapshot.travelLegs![0]!.mode = 'WALK';
    },
  ];
  for (const change of changes) {
    const snapshot = reviewFixture();
    const previous = structuredClone(snapshot.travelLegs![0]!.review!);
    change(snapshot);
    const result = reviewedTravelLegs(snapshot)[0]!.review!;
    assert.equal(result.status, 'needsRecheck');
    assert.equal(result.sourceLabel, previous.sourceLabel);
    assert.equal(result.memo, previous.memo);
    assert.equal(result.checkedAt, previous.checkedAt);
  }
});

test('현지 시간대가 바뀌면 시각 숫자가 같아도 이전 이동 확인을 다시 검토한다', () => {
  const snapshot = reviewFixture();
  snapshot.trip.timezone = 'Asia/Bangkok';
  assert.equal(reviewedTravelLegs(snapshot)[0]!.review!.status, 'needsRecheck');
});

test('재확인 표시에서도 입력한 0분·미입력 null·출처·메모를 보존하고 원본을 수정하지 않는다', () => {
  const snapshot = reviewFixture();
  snapshot.itinerary[0]!.timeSlot = '10:00';
  const original = structuredClone(snapshot);
  const result = reviewedTravelLegs(snapshot)[0]!.review!;
  assert.equal(result.status, 'needsRecheck');
  assert.equal(result.travelMinutes, 0);
  assert.equal(result.walkingMinutes, null);
  assert.equal(result.waitingMinutes, 0);
  assert.equal(result.transferMinutes, null);
  assert.deepEqual(snapshot, original);
});

test('인접하지 않거나 다른 DAY·없는 방문을 가리키는 이동 구간은 제거한다', () => {
  for (const change of [
    (leg: TravelLeg, snapshot: WorkspaceSnapshot) => {
      leg.toScheduleId = snapshot.itinerary[2]!.id;
    },
    (leg: TravelLeg, snapshot: WorkspaceSnapshot) => {
      leg.dayId = snapshot.days[1]!.id;
    },
    (leg: TravelLeg) => {
      leg.fromScheduleId = randomUUID();
    },
  ]) {
    const snapshot = reviewFixture();
    const invalid = structuredClone(snapshot.travelLegs![0]!);
    change(invalid, snapshot);
    snapshot.travelLegs!.push(invalid);
    const result = reviewedTravelLegs(snapshot);
    assert.equal(result.length, 1);
    assert.deepEqual(result[0], snapshot.travelLegs![0]);
  }
});

test('planner.save는 이동 확인을 보존하고 변경된 이용 날짜와 날짜 미정을 재확인 상태로 반영한다', () => {
  const snapshot = reviewFixture();
  const stable = save(snapshot).snapshot.travelLegs![0]!.review!;
  assert.equal(stable.status, 'sourceChecked');
  for (const period of [
    {
      dateMode: 'fixed',
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      dayCount: 2,
    },
    { dateMode: 'undated', startDate: '', endDate: '', dayCount: 2 },
  ] as const) {
    const next = applyPeriod(snapshot, period, randomUUID);
    const result = save(snapshot, plannerInput(next)).snapshot.travelLegs![0]!
      .review!;
    assert.equal(result.status, 'needsRecheck');
    assert.equal(result.travelMinutes, 0);
    assert.equal(result.walkingMinutes, null);
    assert.equal(result.sourceLabel, stable.sourceLabel);
    assert.equal(result.memo, stable.memo);
  }
});

test('planner.save에서도 인접하지 않는 이동 구간을 다른 구간으로 재활용하지 않는다', () => {
  const snapshot = reviewFixture();
  const input = plannerInput(snapshot);
  input.travelLegs![0]!.toScheduleId = input.itinerary[2]!.id;
  assert.deepEqual(save(snapshot, input).snapshot.travelLegs, []);
});

test('재확인이 필요해진 뒤 입력을 예전 값으로 되돌려도 사용자 확인 전에는 자동 확정하지 않는다', () => {
  const snapshot = reviewFixture();
  const oldTitle = snapshot.itinerary[0]!.title;
  snapshot.itinerary[0]!.title = '한 번 바꾼 장소';
  snapshot.travelLegs = reviewedTravelLegs(snapshot);
  snapshot.itinerary[0]!.title = oldTitle;
  assert.equal(
    travelReviewBasis(snapshot, snapshot.travelLegs[0]!),
    snapshot.travelLegs[0]!.review!.basis,
  );
  assert.equal(reviewedTravelLegs(snapshot)[0]!.review!.status, 'needsRecheck');
});

test('확인한 출발/도착 시각은 쌍과 도착일이 필요하고 출발보다 이른 도착을 거절한다', () => {
  const review = reviewFixture().travelLegs![0]!.review!;
  for (const fields of [
    { departureTime: '23:00', arrivalTime: '', arrivalDayOffset: 1 },
    { departureTime: '', arrivalTime: '00:30', arrivalDayOffset: 1 },
    { departureTime: '23:00', arrivalTime: '00:30', arrivalDayOffset: null },
    { departureTime: '23:00', arrivalTime: '00:30', arrivalDayOffset: 0 },
  ])
    assert.equal(
      transitReviewSchema.safeParse({ ...review, ...fields }).success,
      false,
      JSON.stringify(fields),
    );
  assert.equal(
    transitReviewSchema.safeParse({
      ...review,
      departureTime: '23:00',
      arrivalTime: '00:30',
      arrivalDayOffset: 1,
    }).success,
    true,
  );
});

test('이동 확인의 시간은 0~1440 정수 또는 null이며 시각·출처·메모 범위를 검사한다', () => {
  const review = reviewFixture().travelLegs![0]!.review!;
  for (const travelMinutes of [0, 1440, null])
    assert.equal(
      transitReviewSchema.safeParse({ ...review, travelMinutes }).success,
      true,
    );
  for (const fields of [
    { walkingMinutes: -1 },
    { waitingMinutes: 1441 },
    { transferMinutes: 1.5 },
    { departureTime: '24:00' },
    { arrivalDayOffset: 3 },
    { sourceUrl: 'http://source.example.invalid/info' },
    { sourceLabel: '가'.repeat(101) },
    { memo: '가'.repeat(501) },
  ])
    assert.equal(
      transitReviewSchema.safeParse({ ...review, ...fields }).success,
      false,
    );
  const preserved = transitReviewSchema.parse({
    ...review,
    sourceUrl: '',
    sourceLabel: '가'.repeat(100),
    memo: '가'.repeat(500),
  });
  assert.equal(preserved.travelMinutes, 0);
  assert.equal(preserved.walkingMinutes, null);
});

test('이동 확인의 출처·메모도 사용자에게 보이는 문자 수로 제한한다', () => {
  const review = reviewFixture().travelLegs![0]!.review!;
  const candidate: TransitReview = {
    ...review,
    sourceLabel: '😀'.repeat(100),
    memo: '😀'.repeat(500),
  };
  assert.equal(transitReviewSchema.safeParse(candidate).success, true);
});
