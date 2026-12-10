import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { z } from 'zod';
import { workspaceSnapshotSchema } from '@wherego/validation';
import { readDeviceRecord, writeDeviceRecord } from './deviceDatabase';
import { plannerDatabaseEnabled } from './deviceDatabasePolicy';
import { authRevision } from './cloudAuth';
import { requestFoundation } from '@wherego/api-client';
import { serverOptions } from '@/features/workspace/shared/manager/service';
import { useTripStore } from '@/stores/useTripStore';
import { loadStoredGuestSession } from './guestAuthService';
import { trackKpiEvent } from './kpiService';
import { readGuestWorkspace, guestFileUri } from './guestWorkspaceStorage';
import type { GuestWorkspace } from './guestWorkspaceModel';
import type { WorkspaceSnapshot } from '@wherego/domain';

const importSchema = z.object({
  operationId: z.string().uuid(),
  state: z.enum(['pending', 'confirmed']),
  localTripId: z.string().uuid(),
  serverTripId: z.string().uuid(),
  missingMediaIds: z.array(z.string()),
  media: z.array(
    z.object({
      localId: z.string(),
      localPath: z.string(),
      serverId: z.string(),
      path: z.string().nullable(),
    }),
  ),
  idMap: z.record(z.string()),
});
const linkKey = (account: string, trip: string) =>
  `tripprint.link.${account}.${trip}`;
async function readKey(key: string) {
  const stored = plannerDatabaseEnabled
    ? await readDeviceRecord('guest_import_jobs', key)
    : null;
  if (stored !== null) return stored;
  const previous =
    Platform.OS === 'web'
      ? localStorage.getItem(key)
      : await SecureStore.getItemAsync(key);
  if (previous !== null && plannerDatabaseEnabled)
    await writeDeviceRecord('guest_import_jobs', key, previous, null);
  return previous;
}
async function writeKey(key: string, value: string, expected: string | null) {
  await writeDeviceRecord('guest_import_jobs', key, value, expected);
}

export async function localGuestTrips() {
  const guest = await loadStoredGuestSession(false);
  return guest ? { guest, document: await readGuestWorkspace(guest.id) } : null;
}

export async function linkedGuestTrip(account: string, tripId: string) {
  const text = await readKey(linkKey(account, tripId));
  if (!text) return null;
  try {
    return (
      z
        .object({
          operationId: z.string().uuid(),
          serverTripId: z.string().uuid().optional(),
        })
        .parse(JSON.parse(text)).serverTripId ?? null
    );
  } catch {
    return null;
  }
}
export async function linkedGuestTarget(
  account: string,
  tripId: string,
  target: string | undefined,
) {
  if (!target) return undefined;
  const text = await readKey(linkKey(account, tripId));
  if (!text) return target;
  const result = z
    .object({ idMap: z.record(z.string()).optional() })
    .parse(JSON.parse(text));
  return result.idMap?.[target] || target;
}

// 여행별 작업 ID를 보관해 재전송으로 중복 여행이 생기지 않게 한다.
export async function importGuestTrip(
  account: string,
  document: GuestWorkspace,
  trip: WorkspaceSnapshot,
) {
  const started = authRevision();
  const current = () => {
    if (
      useTripStore.getState().currentUser?.id !== account ||
      authRevision() !== started
    )
      throw new Error('계정이 변경됐어요. 다시 로그인해 주세요.');
  };
  if (
    useTripStore.getState().currentUser?.id !== account ||
    useTripStore.getState().currentUser?.authProvider === 'guest'
  )
    throw new Error('ACCOUNT_CHANGED');
  const key = linkKey(account, trip.trip.id);
  let operationId = Crypto.randomUUID();
  const text = await readKey(key);
  current();
  let storedPayload = text;
  const writeOperation = async (value: string) => {
    current();
    await writeKey(key, value, storedPayload);
    storedPayload = value;
    current();
  };
  const previous = text
    ? z
        .object({
          operationId: z.string().uuid(),
          serverTripId: z.string().uuid().optional(),
          sourceTrip: workspaceSnapshotSchema.optional(),
          sourceFiles: z
            .record(
              z.object({
                uri: z.string(),
                mimeType: z.enum(['image/jpeg', 'image/png']),
              }),
            )
            .optional(),
        })
        .parse(JSON.parse(text))
    : null;
  if (previous?.serverTripId) return previous.serverTripId;
  if (previous) operationId = previous.operationId;
  const sourceTrip = previous?.sourceTrip || trip;
  const sourceFiles = previous?.sourceFiles || document.files;
  await writeOperation(
    JSON.stringify({ operationId, sourceTrip, sourceFiles }),
  );
  const options = await serverOptions(account);
  current();
  const submit = async () =>
    importSchema.parse(
      (
        await requestFoundation(options, `/guest-import/${operationId}`, {
          method: 'POST',
          body: JSON.stringify({
            guestContextRef: document.ownerId,
            trip: sourceTrip,
          }),
        })
      ).data,
    );
  let result = await submit();
  current();
  operationId = result.operationId;
  await writeOperation(
    JSON.stringify({ operationId, sourceTrip, sourceFiles }),
  );
  for (const localId of result.missingMediaIds) {
    current();
    const media = result.media.find((item) => item.localId === localId);
    const file = media && sourceFiles[media.localPath];
    if (!file)
      throw new Error(
        '사진 원본을 찾지 못했어요. 이 기기의 기록을 확인한 뒤 다시 시도해 주세요.',
      );
    const bytes =
      Platform.OS === 'web'
        ? await (await fetch(file.uri)).arrayBuffer()
        : await new File(guestFileUri(file.uri)).arrayBuffer();
    current();
    await requestFoundation(
      options,
      `/guest-import/${operationId}/files/${localId}`,
      {
        method: 'POST',
        headers: { 'Content-Type': file.mimeType },
        body: bytes,
      },
    );
  }
  current();
  if (result.state !== 'confirmed') result = await submit();
  current();
  if (result.state !== 'confirmed')
    throw new Error('연결 결과를 확인하지 못했어요. 다시 시도해 주세요.');
  await writeOperation(
    JSON.stringify({
      operationId,
      sourceTrip,
      sourceFiles,
      serverTripId: result.serverTripId,
      idMap: result.idMap,
    }),
  );
  trackKpiEvent('guest_import_complete', {
    dedupeKey: `guest_import:${result.serverTripId}`,
  });
  return result.serverTripId;
}
