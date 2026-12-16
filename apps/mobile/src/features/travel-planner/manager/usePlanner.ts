import { useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient, onlineManager } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { reviewedTravelLegs, type WorkspaceSnapshot } from '@wherego/domain';
import { useTripStore } from '@/stores/useTripStore';
import { workspaceQueryOptions } from '@/features/workspace/shared/manager/tripQueries';
import { plannerInput, samePlan } from '../model/plannerDraft';
import { selectPlannerInitialDay } from '../model/plannerToday';
import {
  plannerFailure,
  samePlannerOperation,
  type PlannerSaveStage,
} from '../model/plannerRequest';
import {
  createPlannerTrip,
  readPlanner,
  commitPlannerTrip,
} from './plannerRepository';
import {
  plannerKey,
  usePlannerStore,
  type PendingPlanSave,
} from './plannerStore';
import { preservePendingPlan, clearPendingPlan } from './pendingPlanStorage';
import { plannerDatabaseEnabled } from '@/services/deviceDatabasePolicy';
import { trackKpiEvent } from '@/services/kpiService';

export function usePlanner(tripId: string) {
  const user = useTripStore((state) => state.currentUser);
  const owner = user?.id || '';
  const key = plannerKey(owner, tripId);
  const session = usePlannerStore((state) => state.sessions[key]);
  const generation = usePlannerStore((state) => state.generation);
  const restored = usePlannerStore(
    (state) => state.restorationReady && state.restoringOwner === owner,
  );
  const restoreFailed = usePlannerStore((state) => state.restoreFailed);
  const cache = useQueryClient();
  const lock = useRef(false);
  const current = () =>
    useTripStore.getState().currentUser?.id === owner &&
    usePlannerStore.getState().generation === generation;
  const query = useQuery({
    ...workspaceQueryOptions(owner, tripId),
    enabled: Boolean(owner && tripId && !session && restored),
    networkMode: 'always',
  });
  const initialDay = useMemo(
    () => (query.data ? selectPlannerInitialDay(query.data, new Date()) : null),
    [query.data],
  );
  useEffect(() => {
    if (
      !restored ||
      !query.data ||
      !owner ||
      useTripStore.getState().currentUser?.id !== owner ||
      usePlannerStore.getState().generation !== generation ||
      usePlannerStore.getState().sessions[key]
    )
      return;
    usePlannerStore.getState().set(key, {
      owner,
      routeId: tripId,
      draft: query.data,
      baseline: query.data,
      dayId: initialDay?.dayId || '',
      selectedVisitId: null,
      status: 'saved',
      pending: null,
    });
  }, [query.data, owner, key, tripId, restored, generation, initialDay]);

  const editable = Boolean(
    restored &&
    !restoreFailed &&
    session &&
    session.draft.myRole === 'owner' &&
    session.draft.trip.status !== 'ARCHIVED' &&
    session.status !== 'saving' &&
    !session.pending &&
    (user?.authProvider === 'guest' || onlineManager.isOnline()),
  );
  const patch = (
    update: (snapshot: WorkspaceSnapshot) => WorkspaceSnapshot,
  ) => {
    if (!current() || !editable) return;
    usePlannerStore.getState().patch(key, (state) =>
      state.pending || state.status === 'saving'
        ? state
        : (() => {
            const next = update(state.draft);
            return {
              ...state,
              draft: { ...next, travelLegs: reviewedTravelLegs(next) },
              status: 'draft' as const,
            };
          })(),
    );
  };
  const selectDay = (dayId: string) => {
    if (current())
      usePlannerStore.getState().patch(key, (state) => ({ ...state, dayId }));
  };
  const selectVisit = (id: string | null) => {
    if (current())
      usePlannerStore
        .getState()
        .patch(key, (state) => ({ ...state, selectedVisitId: id }));
  };

  function ownsOperation(commandKey: string): boolean {
    return samePlannerOperation(
      { owner, generation, commandKey },
      {
        owner: useTripStore.getState().currentUser?.id,
        generation: usePlannerStore.getState().generation,
        commandKey:
          usePlannerStore.getState().sessions[key]?.pending?.commandKey,
      },
    );
  }
  async function persistRequest(request: PendingPlanSave) {
    if (!ownsOperation(request.commandKey))
      throw new Error('STALE_PLANNER_OPERATION');
    await preservePendingPlan(key, usePlannerStore.getState().sessions[key]!);
    if (!ownsOperation(request.commandKey))
      throw new Error('STALE_PLANNER_OPERATION');
  }

  async function save(): Promise<boolean> {
    const state = usePlannerStore.getState().sessions[key];
    if (
      !restored ||
      restoreFailed ||
      !state ||
      lock.current ||
      state.status === 'saving' ||
      !current()
    )
      return false;
    if (user?.authProvider !== 'guest' && !onlineManager.isOnline()) {
      // 앞선 서버 요청 결과는 오프라인 상태만으로 실패를 확정할 수 없다.
      if (!state.pending)
        usePlannerStore
          .getState()
          .patch(key, (previous) => ({ ...previous, status: 'failed' }));
      return false;
    }
    if (!plannerDatabaseEnabled) {
      usePlannerStore
        .getState()
        .patch(key, (previous) => ({ ...previous, status: 'failed' }));
      return false;
    }
    lock.current = true;
    const wasFirstSave = !state.baseline?.trip.id;
    let stage: PlannerSaveStage = 'prepare';
    let request: PendingPlanSave | null = state.pending;
    try {
      request ||= {
        createKey: Crypto.randomUUID(),
        commandKey: Crypto.randomUUID(),
        input: plannerInput(state.draft),
        serverId: state.baseline?.trip.id,
        version: state.baseline?.trip.version,
      };
      const operation = request;
      usePlannerStore.getState().patch(key, (previous) => ({
        ...previous,
        status: 'saving',
        pending: operation,
      }));
      await persistRequest(operation);
      if (!operation.serverId) {
        stage = 'create';
        const trip = await createPlannerTrip(
          owner,
          operation.input.trip,
          operation.createKey,
          generation,
        );
        if (!ownsOperation(operation.commandKey)) return false;
        operation.serverId = trip.id;
        operation.version = trip.version;
        operation.created = true;
        usePlannerStore.getState().patch(key, (previous) => ({
          ...previous,
          pending: { ...operation },
        }));
        await persistRequest(operation);
      }
      if (operation.created && !operation.mapped) {
        stage = 'load-created';
        const created = await readPlanner(
          owner,
          operation.serverId,
          generation,
        );
        if (!ownsOperation(operation.commandKey)) return false;
        if (created.days.length !== operation.input.days.length)
          throw new Error('CREATED_DAYS_CHANGED');
        const ids = new Map(
          operation.input.days.map((day, index) => [
            day.id,
            created.days[index]!.id,
          ]),
        );
        operation.version = created.trip.version;
        operation.input = {
          ...operation.input,
          days: operation.input.days.map((day) => ({
            ...day,
            id: ids.get(day.id)!,
          })),
          itinerary: operation.input.itinerary.map((item) => ({
            ...item,
            dayId: ids.get(item.dayId)!,
          })),
          travelLegs: operation.input.travelLegs?.map((leg) => ({
            ...leg,
            dayId: ids.get(leg.dayId)!,
          })),
        };
        operation.mapped = true;
        usePlannerStore.getState().patch(key, (previous) => ({
          ...previous,
          pending: { ...operation },
          baseline: created,
          draft: {
            ...previous.draft,
            trip: { ...previous.draft.trip, id: created.trip.id },
            days: operation.input.days,
            itinerary: operation.input.itinerary,
            travelLegs: operation.input.travelLegs,
          },
          dayId: ids.get(previous.dayId) || created.days[0]!.id,
        }));
        await persistRequest(operation);
      }
      if (!ownsOperation(operation.commandKey)) return false;
      stage = 'command';
      const committed = await commitPlannerTrip(
        owner,
        operation.serverId,
        operation.version!,
        operation.input,
        operation.commandKey,
        generation,
      );
      stage = 'confirm';
      const saved = await readPlanner(owner, operation.serverId, generation);
      if (!ownsOperation(operation.commandKey)) return false;
      if (saved.trip.version !== committed.tripVersion)
        throw new Error('PLANNER_CHANGED_AFTER_SAVE');
      await clearPendingPlan(key, operation.commandKey);
      if (!ownsOperation(operation.commandKey)) return false;
      usePlannerStore.getState().patch(key, (previous) => ({
        ...previous,
        baseline: saved,
        draft: saved,
        pending: null,
        status: 'saved',
      }));
      void cache.invalidateQueries({ queryKey: ['wherego', owner] });
      trackKpiEvent(wasFirstSave ? 'plan_first_save' : 'plan_save', {
        dateMode: saved.trip.dateMode ?? 'fixed',
        dayCount: saved.days.length,
        ...(wasFirstSave ? { dedupeKey: `first_save:${saved.trip.id}` } : {}),
      });
      if (
        saved.travelLegs?.some((leg) => leg.review?.status === 'sourceChecked')
      ) {
        trackKpiEvent('transit_review_save', {
          dedupeKey: `transit:${saved.trip.id}:${saved.trip.version}`,
        });
      }
      return true;
    } catch (error) {
      if (!current() || (request && !ownsOperation(request.commandKey)))
        return false;
      let status = plannerFailure(error, stage, Boolean(state.pending));
      if (status === 'failed' && request) {
        try {
          await clearPendingPlan(key, request.commandKey);
        } catch {
          status = 'unknown';
        }
      }
      if (!current() || (request && !ownsOperation(request.commandKey)))
        return false;
      usePlannerStore.getState().patch(key, (previous) => ({
        ...previous,
        pending: status === 'failed' ? null : previous.pending,
        status,
      }));
      return false;
    } finally {
      lock.current = false;
    }
  }

  async function reload(): Promise<void> {
    const state = usePlannerStore.getState().sessions[key];
    const id = state?.pending?.serverId || state?.baseline?.trip.id;
    if (!state || !id || !current() || lock.current) return;
    lock.current = true;
    const commandKey = state.pending?.commandKey;
    try {
      const latest = await readPlanner(owner, id, generation);
      if (!current()) return;
      if (commandKey) await clearPendingPlan(key, commandKey);
      if (!current() || (commandKey && !ownsOperation(commandKey))) return;
      usePlannerStore.getState().patch(key, (previous) => ({
        ...previous,
        baseline: latest,
        draft: latest,
        pending: null,
        status: 'saved',
        dayId: latest.days.some((day) => day.id === previous.dayId)
          ? previous.dayId
          : latest.days[0]!.id,
      }));
    } catch {
      if (current())
        usePlannerStore
          .getState()
          .patch(key, (previous) => ({ ...previous, status: 'failed' }));
    } finally {
      lock.current = false;
    }
  }
  return {
    user,
    owner,
    key,
    session,
    query,
    initialDayIssue: initialDay?.issue || null,
    patch,
    selectDay,
    selectVisit,
    save,
    reload,
    dirty: Boolean(
      session &&
      (!session.baseline || !samePlan(session.draft, session.baseline)),
    ),
    editable,
  };
}
