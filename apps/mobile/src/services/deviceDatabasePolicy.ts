// 2026-11-20 사용자가 보류했던 기기 DB(IndexedDB·SQLite) 적용을 2026-11-26 사용자 승인으로 해제했다.
// 기기 안 표 3개(guest_documents·guest_import_jobs·planner_pending_saves)만 쓰며 서버(D1) 구조는 바꾸지 않는다.
export const plannerDatabaseEnabled = true;

export function requirePlannerDatabase(): void {
  if (!plannerDatabaseEnabled)
    throw new Error('DEVICE_DATABASE_REVIEW_PENDING');
}
