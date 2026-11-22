import {
  guestWorkspaceSchema,
  type GuestWorkspace,
} from './guestWorkspaceModel';
import { readDeviceRecord, writeDeviceRecord } from './deviceDatabase';
import { readGuestWorkspace as readLegacy } from './guestWorkspaceLegacy';
import { plannerDatabaseEnabled } from './deviceDatabasePolicy';
export { guestFileUri, cleanGuestFiles } from './guestWorkspaceLegacy';

const migrations = new Map<string, Promise<GuestWorkspace>>();

// 기존 파일은 복사·재조회가 확인돼도 자동 삭제하지 않는다. 손상된 원본을 빈 문서로 대체하지 않는다.
export async function readGuestWorkspace(
  userId: string,
): Promise<GuestWorkspace> {
  // DB 구조 검토 중에는 기존 기록만 읽어 시작 검사를 유지한다. 새 구조 생성·이전·저장은 하지 않는다.
  if (!plannerDatabaseEnabled) {
    const original = await readLegacy(userId);
    if (original.ownerId !== userId) throw new Error('GUEST_OWNER_MISMATCH');
    return original;
  }
  const text = await readDeviceRecord('guest_documents', userId);
  if (text !== null) return checkedDocument(text, userId);
  let migration = migrations.get(userId);
  if (!migration) {
    migration = migrate(userId).finally(() => migrations.delete(userId));
    migrations.set(userId, migration);
  }
  return migration;
}
async function migrate(userId: string): Promise<GuestWorkspace> {
  const original = await readLegacy(userId);
  if (original.ownerId !== userId) throw new Error('GUEST_OWNER_MISMATCH');
  const existing = await readDeviceRecord('guest_documents', userId);
  if (existing === null)
    await writeDeviceRecord(
      'guest_documents',
      userId,
      JSON.stringify(original),
    );
  const stored = await readDeviceRecord('guest_documents', userId);
  if (stored === null) throw new Error('GUEST_MIGRATION_UNCONFIRMED');
  return checkedDocument(stored, userId);
}
function checkedDocument(text: string, userId: string): GuestWorkspace {
  const document = guestWorkspaceSchema.parse(JSON.parse(text));
  if (document.ownerId !== userId) throw new Error('GUEST_OWNER_MISMATCH');
  return document;
}
export async function writeGuestWorkspace(
  document: GuestWorkspace,
): Promise<void> {
  const valid = guestWorkspaceSchema.parse(document);
  await writeDeviceRecord(
    'guest_documents',
    valid.ownerId,
    JSON.stringify(valid),
  );
}
