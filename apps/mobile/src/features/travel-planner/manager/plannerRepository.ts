import { z } from 'zod';
import type { WorkspaceSnapshot, PersistedTripInput } from '@wherego/domain';
import {
  createFoundationTrip,
  deleteServerTrip,
  getWorkspace,
  requestFoundation,
  sendWorkspaceCommand,
} from '@wherego/api-client';
import {
  plannerSaveSchema,
  workspaceTripSchema,
  type PlannerSaveInput,
} from '@wherego/validation';
import { serverOptions } from '@/features/workspace/shared/manager/service';
import { useTripStore } from '@/stores/useTripStore';
import { readGuestWorkspace } from '@/services/guestWorkspaceStorage';
import { usePlannerStore } from './plannerStore';

export type OwnedPlace = {
  tripId: string;
  country: string;
  city: string;
  visit: WorkspaceSnapshot['itinerary'][number];
};

function current(owner: string, generation: number): void {
  if (
    useTripStore.getState().currentUser?.id !== owner ||
    usePlannerStore.getState().generation !== generation
  )
    throw new Error('ACCOUNT_CHANGED');
}

export async function createPlannerTrip(
  owner: string,
  input: PersistedTripInput,
  key: string,
  generation = usePlannerStore.getState().generation,
) {
  current(owner, generation);
  const options = await serverOptions(owner);
  current(owner, generation);
  const response = await createFoundationTrip(options, input, key);
  current(owner, generation);
  return z.object({ trip: workspaceTripSchema }).parse(response.data).trip;
}

export async function readPlanner(
  owner: string,
  tripId: string,
  generation = usePlannerStore.getState().generation,
): Promise<WorkspaceSnapshot> {
  current(owner, generation);
  const options = await serverOptions(owner);
  current(owner, generation);
  const snapshot = await getWorkspace(options, tripId);
  current(owner, generation);
  return snapshot;
}

export async function commitPlannerTrip(
  owner: string,
  tripId: string,
  version: number,
  input: PlannerSaveInput,
  key: string,
  generation = usePlannerStore.getState().generation,
) {
  current(owner, generation);
  const options = await serverOptions(owner);
  current(owner, generation);
  const response = await sendWorkspaceCommand(
    options,
    tripId,
    version,
    { operation: 'planner.save', input: plannerSaveSchema.parse(input) },
    key,
  );
  current(owner, generation);
  return response;
}

export async function removePlannerTrip(
  owner: string,
  tripId: string,
  key: string,
  generation = usePlannerStore.getState().generation,
): Promise<void> {
  current(owner, generation);
  const options = await serverOptions(owner);
  current(owner, generation);
  await deleteServerTrip(options, tripId, key);
  current(owner, generation);
}

export async function readOwnedPlaces(
  owner: string,
  query: string,
  generation = usePlannerStore.getState().generation,
): Promise<OwnedPlace[]> {
  current(owner, generation);
  if (useTripStore.getState().currentUser?.authProvider === 'guest') {
    const document = await readGuestWorkspace(owner);
    current(owner, generation);
    const q = query.trim().toLocaleLowerCase();
    return document.trips
      .flatMap((snapshot) =>
        snapshot.itinerary
          .filter((visit) => visit.type === 'PLACE' || visit.type === 'STAY')
          .map((visit) => ({
            tripId: snapshot.trip.id,
            country: snapshot.trip.country,
            city: snapshot.trip.city,
            visit,
          })),
      )
      .filter(
        (item) =>
          !q ||
          `${item.visit.title} ${item.visit.address} ${item.city}`
            .toLocaleLowerCase()
            .includes(q),
      )
      .slice(0, 100);
  }
  const options = await serverOptions(owner);
  current(owner, generation);
  const response = await requestFoundation(
    options,
    `/planner/places?q=${encodeURIComponent(query.trim())}`,
  );
  current(owner, generation);
  return z
    .array(
      z.object({
        tripId: z.string().uuid(),
        country: z.string(),
        city: z.string(),
        visit: z.object({
          id: z.string().uuid(),
          dayId: z.string().uuid(),
          title: z.string(),
          type: z.enum(['PLACE', 'STAY']),
          timeSlot: z.string().nullable(),
          sortOrder: z.number(),
          memo: z.string().nullable(),
          address: z.string(),
          googlePlaceId: z
            .string()
            .regex(/^[A-Za-z0-9_-]{1,200}$/)
            .optional(),
          location: z
            .object({ latitude: z.number(), longitude: z.number() })
            .nullable()
            .optional(),
          durationMinutes: z.number().nullable().optional(),
        }),
      }),
    )
    .parse(response.data);
}
