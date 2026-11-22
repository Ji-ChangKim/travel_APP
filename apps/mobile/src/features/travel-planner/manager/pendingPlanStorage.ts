import { z } from 'zod';
import {
  plannerSaveSchema,
  workspaceSnapshotSchema,
} from '@wherego/validation';
import {
  readDeviceRecord,
  readDeviceRecords,
  removeDeviceRecord,
  writeDeviceRecord,
} from '@/services/deviceDatabase';
import type { PlannerSession } from './plannerStore';

const savedSessionSchema = z.object({
  owner: z.string().uuid(),
  routeId: z.string().uuid(),
  baseline: workspaceSnapshotSchema.nullable(),
  draft: workspaceSnapshotSchema,
  dayId: z.string().uuid(),
  selectedVisitId: z.string().uuid().nullable(),
  status: z.enum(['draft', 'saving', 'saved', 'unknown', 'failed', 'conflict']),
  pending: z.object({
    created: z.boolean().optional(),
    mapped: z.boolean().optional(),
    createKey: z.string().uuid(),
    commandKey: z.string().uuid(),
    input: plannerSaveSchema,
    serverId: z.string().uuid().optional(),
    version: z.number().int().positive().optional(),
  }),
});

export async function preservePendingPlan(
  key: string,
  session: PlannerSession,
): Promise<void> {
  const valid = savedSessionSchema.parse(session);
  const previous = await readDeviceRecord('planner_pending_saves', key);
  if (
    previous !== null &&
    savedSessionSchema.parse(JSON.parse(previous)).pending.commandKey !==
      valid.pending.commandKey
  )
    throw new Error('PENDING_OPERATION_CHANGED');
  await writeDeviceRecord(
    'planner_pending_saves',
    key,
    JSON.stringify(valid),
    previous,
  );
}
export async function clearPendingPlan(
  key: string,
  commandKey: string,
): Promise<void> {
  const text = await readDeviceRecord('planner_pending_saves', key);
  if (text === null) return;
  const stored = savedSessionSchema.parse(JSON.parse(text));
  if (stored.pending.commandKey === commandKey)
    await removeDeviceRecord('planner_pending_saves', key, text);
}
export async function restorePendingPlans(
  owner: string,
): Promise<PlannerSession[]> {
  const texts = await readDeviceRecords('planner_pending_saves', `${owner}:`);
  return texts.map((text) => {
    const session = savedSessionSchema.parse(JSON.parse(text));
    if (session.owner !== owner || session.draft.trip.ownerId !== owner)
      throw new Error('PENDING_OWNER_MISMATCH');
    return { ...session, status: 'unknown' as const };
  });
}
