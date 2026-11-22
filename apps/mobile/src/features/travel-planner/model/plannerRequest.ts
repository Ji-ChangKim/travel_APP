import {
  FoundationClientError,
  foundationErrorCode,
} from '@wherego/api-client';

export type PlannerSaveStage =
  'prepare' | 'create' | 'load-created' | 'command' | 'confirm';

export function plannerFailure(
  error: unknown,
  stage: PlannerSaveStage,
  previousUnconfirmed = false,
): 'failed' | 'conflict' | 'unknown' {
  if (
    error instanceof FoundationClientError &&
    stage === 'command' &&
    [409, 412].includes(error.status) &&
    foundationErrorCode(error) === 'VERSION_CONFLICT'
  )
    return 'conflict';
  if (error instanceof Error && error.message === 'PLANNER_CHANGED_AFTER_SAVE')
    return 'conflict';
  if (previousUnconfirmed) return 'unknown';
  // 읽기 실패는 직전 쓰기의 실패를 증명하지 않는다. 명확한 쓰기 거절에만 편집 잠금을 푼다.
  if (
    stage === 'prepare' ||
    (error instanceof FoundationClientError &&
      ['create', 'command'].includes(stage) &&
      [400, 401, 403, 404, 413, 422, 429].includes(error.status))
  )
    return 'failed';
  return 'unknown';
}

export function samePlannerOperation(
  expected: { owner: string; generation: number; commandKey: string },
  current: { owner?: string; generation: number; commandKey?: string },
): boolean {
  return (
    expected.owner === current.owner &&
    expected.generation === current.generation &&
    expected.commandKey === current.commandKey
  );
}
