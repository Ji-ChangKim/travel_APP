// 2026-11-20 DB 구조 검토가 끝날 때까지 생성·이전·새 구조 조회를 실행하지 않는다.
export const plannerDatabaseEnabled = false;

export function requirePlannerDatabase(): void {
  if (!plannerDatabaseEnabled)
    throw new Error('DEVICE_DATABASE_REVIEW_PENDING');
}
