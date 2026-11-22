import { create } from 'zustand';
import * as Crypto from 'expo-crypto';
import type { PersistedTripInput, WorkspaceSnapshot } from '@wherego/domain';
import { newTrip, type PlannerSaveInput } from '@wherego/validation';

export type PendingPlanSave = {
  created?: boolean;
  mapped?: boolean;
  createKey: string;
  commandKey: string;
  input: PlannerSaveInput;
  serverId?: string;
  version?: number;
};
export type PlannerSession = {
  owner: string;
  routeId: string;
  baseline: WorkspaceSnapshot | null;
  draft: WorkspaceSnapshot;
  dayId: string;
  selectedVisitId: string | null;
  status: 'draft' | 'saving' | 'saved' | 'unknown' | 'failed' | 'conflict';
  pending: PendingPlanSave | null;
};
type PlannerState = {
  generation: number;
  restoringOwner: string | null;
  restorationReady: boolean;
  restoreFailed: boolean;
  sessions: Record<string, PlannerSession>;
  set: (key: string, session: PlannerSession) => void;
  patch: (
    key: string,
    update: (session: PlannerSession) => PlannerSession,
  ) => void;
  remove: (key: string) => void;
};
export const plannerKey = (owner: string, id: string) => `${owner}:${id}`;
export const usePlannerStore = create<PlannerState>((set) => ({
  generation: 0,
  restoringOwner: null,
  restorationReady: false,
  restoreFailed: false,
  sessions: {},
  set: (key, session) =>
    set((state) => ({ sessions: { ...state.sessions, [key]: session } })),
  patch: (key, update) =>
    set((state) =>
      state.sessions[key]
        ? {
            sessions: { ...state.sessions, [key]: update(state.sessions[key]) },
          }
        : state,
    ),
  remove: (key) =>
    set((state) => ({
      sessions: Object.fromEntries(
        Object.entries(state.sessions).filter(([id]) => id !== key),
      ),
    })),
}));

export function beginPlanner(
  owner: string,
  nickname: string,
  input: PersistedTripInput,
): string {
  const id = Crypto.randomUUID();
  const snapshot = newTrip(input, owner, nickname, id, Crypto.randomUUID);
  const key = plannerKey(owner, id);
  usePlannerStore.getState().set(key, {
    owner,
    routeId: id,
    baseline: null,
    draft: snapshot,
    dayId: snapshot.days[0]!.id,
    selectedVisitId: null,
    status: 'draft',
    pending: null,
  });
  return id;
}
