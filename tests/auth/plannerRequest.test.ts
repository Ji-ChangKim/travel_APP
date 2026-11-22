import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { FoundationClientError } from '@wherego/api-client';
import {
  plannerFailure,
  samePlannerOperation,
  type PlannerSaveStage,
} from '../../apps/mobile/src/features/travel-planner/model/plannerRequest';

function apiError(status: number, code = 'VALIDATION_FAILED') {
  return new FoundationClientError(status, { error: { code } });
}

test('쓰기 전 준비 실패는 실패로 알리되 이전 미확인 요청이 있으면 그 상태를 유지한다', () => {
  for (const error of [
    new Error('DEVICE_WRITE_UNCONFIRMED'),
    new Error('PENDING_OPERATION_CHANGED'),
    new SyntaxError('invalid stored document'),
  ]) {
    assert.equal(plannerFailure(error, 'prepare'), 'failed');
    assert.equal(plannerFailure(error, 'prepare', true), 'unknown');
  }
});

test('첫 생성·변경 요청의 명확한 HTTP 거부만 확정 실패로 분류한다', () => {
  for (const stage of ['create', 'command'] as const)
    for (const status of [400, 401, 403, 404, 413, 422, 429])
      assert.equal(
        plannerFailure(apiError(status), stage),
        'failed',
        `${stage}/${status}`,
      );
});

test('이전 쓰기가 미확인인 재시도에서는 새 거부 응답으로 원래 요청을 지우지 않는다', () => {
  for (const stage of [
    'prepare',
    'create',
    'load-created',
    'command',
    'confirm',
  ] as const)
    for (const status of [400, 401, 403, 404, 413, 422, 429])
      assert.equal(
        plannerFailure(apiError(status), stage, true),
        'unknown',
        `${stage}/${status}`,
      );
});

test('생성 뒤 상세 조회와 저장 뒤 재조회 실패는 직전 쓰기 실패를 증명하지 않는다', () => {
  for (const stage of ['load-created', 'confirm'] as const)
    for (const status of [400, 401, 403, 404, 413, 422, 429, 500, 503])
      assert.equal(
        plannerFailure(apiError(status), stage),
        'unknown',
        `${stage}/${status}`,
      );
});

test('쓰기 이후의 응답 유실·시간 초과·파손된 성공 응답·서버 장애는 결과 미확인이다', () => {
  const errors = [
    new TypeError('offline'),
    new DOMException('timeout', 'TimeoutError'),
    new SyntaxError('broken success response'),
    apiError(408),
    apiError(500),
    apiError(502),
    apiError(503),
  ];
  for (const stage of ['create', 'load-created', 'command', 'confirm'] as const)
    for (const error of errors)
      assert.equal(
        plannerFailure(error, stage),
        'unknown',
        `${stage}/${error.name}`,
      );
});

test('여행 버전 충돌과 저장 직후 확인한 버전 변화만 충돌로 분류한다', () => {
  assert.equal(
    plannerFailure(apiError(409, 'VERSION_CONFLICT'), 'command'),
    'conflict',
  );
  assert.equal(
    plannerFailure(apiError(412, 'VERSION_CONFLICT'), 'command'),
    'conflict',
  );
  assert.equal(
    plannerFailure(new Error('PLANNER_CHANGED_AFTER_SAVE'), 'confirm'),
    'conflict',
  );
  assert.equal(
    plannerFailure(new Error('VERSION_CONFLICT'), 'command'),
    'unknown',
  );
});

test('같은 409라도 요청 키 재사용·만료·보관 상태를 여행 버전 충돌로 바꾸지 않는다', () => {
  for (const code of [
    'REQUEST_KEY_REUSED',
    'REQUEST_KEY_EXPIRED',
    'TRIP_ARCHIVED',
  ])
    assert.equal(
      plannerFailure(apiError(409, code), 'command'),
      'unknown',
      code,
    );
  assert.equal(
    plannerFailure(new FoundationClientError(409, null), 'command'),
    'unknown',
  );
  assert.equal(
    plannerFailure(new FoundationClientError(412, null), 'command'),
    'unknown',
  );
});

test('읽기 단계의 HTTP 충돌 응답만으로 앞선 쓰기의 버전 충돌을 확정하지 않는다', () => {
  for (const stage of ['load-created', 'confirm'] as const)
    for (const status of [409, 412])
      assert.equal(
        plannerFailure(apiError(status, 'VERSION_CONFLICT'), stage),
        'unknown',
        `${stage}/${status}`,
      );
});

test('동일 저장 작업은 계정·세대·명령 키가 모두 일치해야 한다', () => {
  const expected = {
    owner: randomUUID(),
    generation: 7,
    commandKey: randomUUID(),
  };
  assert.equal(samePlannerOperation(expected, { ...expected }), true);
  assert.equal(
    samePlannerOperation(expected, { ...expected, owner: randomUUID() }),
    false,
  );
  assert.equal(
    samePlannerOperation(expected, { ...expected, generation: 8 }),
    false,
  );
  assert.equal(
    samePlannerOperation(expected, { ...expected, commandKey: randomUUID() }),
    false,
  );
});

test('A→B→A 계정 전환 뒤 같은 계정·명령 키로 돌아와도 이전 세대 응답을 거절한다', () => {
  const ownerA = randomUUID();
  const ownerB = randomUUID();
  const expected = { owner: ownerA, generation: 1, commandKey: randomUUID() };
  const history = [
    { owner: ownerB, generation: 2, commandKey: expected.commandKey },
    { owner: ownerA, generation: 3, commandKey: expected.commandKey },
  ];
  history.forEach((current) =>
    assert.equal(samePlannerOperation(expected, current), false),
  );
  assert.equal(
    samePlannerOperation({ ...expected, generation: 3 }, history[1]!),
    true,
  );
});

test('같은 계정에서 새 명령 키를 시작하면 이전 완료·삭제 응답이 새 작업에 적용되지 않는다', () => {
  const expected = {
    owner: randomUUID(),
    generation: 4,
    commandKey: randomUUID(),
  };
  const newer = { ...expected, commandKey: randomUUID() };
  assert.equal(samePlannerOperation(expected, newer), false);
  assert.equal(samePlannerOperation(newer, expected), false);
  assert.equal(
    samePlannerOperation(expected, {
      owner: expected.owner,
      generation: expected.generation,
    }),
    false,
  );
  assert.equal(
    samePlannerOperation(expected, {
      generation: expected.generation,
      commandKey: expected.commandKey,
    }),
    false,
  );
});

// 이 검사는 저장소 자체가 아니라 같은 요청을 유지할지 결정하는 순수 분류만 다룬다.
test('알 수 없는 실패 객체도 쓰기 후에는 가짜 성공이나 확정 실패로 바꾸지 않는다', () => {
  for (const stage of [
    'create',
    'load-created',
    'command',
    'confirm',
  ] satisfies PlannerSaveStage[])
    for (const error of [null, undefined, 'connection lost', { status: 422 }])
      assert.equal(plannerFailure(error, stage), 'unknown');
});
