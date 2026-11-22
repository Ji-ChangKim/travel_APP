import type {
  WorkspaceSnapshot,
  WorkspaceSchedule,
  PersistedTripInput,
} from '@wherego/domain';
import { plannerSaveSchema, type PlannerSaveInput } from '@wherego/validation';

export function plannerInput(snapshot: WorkspaceSnapshot): PlannerSaveInput {
  const { title, country, city, timezone, startDate, endDate } = snapshot.trip;
  return plannerSaveSchema.parse({
    trip: {
      title,
      country,
      city,
      timezone,
      startDate,
      endDate,
      dateMode: snapshot.trip.dateMode || 'fixed',
      dayCount: snapshot.days.length,
    },
    days: snapshot.days,
    itinerary: snapshot.itinerary,
    travelLegs: snapshot.travelLegs || [],
  });
}

export function samePlan(
  left: WorkspaceSnapshot,
  right: WorkspaceSnapshot,
): boolean {
  return (
    JSON.stringify({
      trip: left.trip,
      days: left.days,
      itinerary: left.itinerary,
      travelLegs: left.travelLegs,
    }) ===
    JSON.stringify({
      trip: right.trip,
      days: right.days,
      itinerary: right.itinerary,
      travelLegs: right.travelLegs,
    })
  );
}

export type PlannerPeriod = Required<
  Pick<PersistedTripInput, 'startDate' | 'endDate' | 'dateMode' | 'dayCount'>
>;

export function periodRemovesInput(
  snapshot: WorkspaceSnapshot,
  count: number,
): boolean {
  const removed = new Set(snapshot.days.slice(count).map((day) => day.id));
  return (
    snapshot.itinerary.some((item) => removed.has(item.dayId)) ||
    snapshot.days
      .slice(count)
      .some((day) =>
        Boolean(day.conditions || day.planTitle || day.planConcept),
      )
  );
}

export function applyPeriod(
  snapshot: WorkspaceSnapshot,
  period: PlannerPeriod,
  identify: () => string,
): WorkspaceSnapshot {
  const days = Array.from({ length: period.dayCount }, (_, index) => ({
    ...snapshot.days[index],
    id: snapshot.days[index]?.id || identify(),
    dayNumber: index + 1,
    tripDate:
      period.dateMode === 'undated'
        ? ''
        : new Date(Date.parse(period.startDate) + index * 86400000)
            .toISOString()
            .slice(0, 10),
  }));
  const ids = new Set(days.map((day) => day.id));
  return {
    ...snapshot,
    trip: { ...snapshot.trip, ...period },
    days,
    itinerary: snapshot.itinerary.filter((item) => ids.has(item.dayId)),
  };
}

export function orderVisits(
  items: WorkspaceSchedule[],
  dayId: string,
): WorkspaceSchedule[] {
  return items
    .filter((item) => item.dayId === dayId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function normalizeVisits(
  items: WorkspaceSchedule[],
): WorkspaceSchedule[] {
  const dayIds = [...new Set(items.map((item) => item.dayId))];
  return dayIds.flatMap((day) =>
    orderVisits(items, day).map((item, index) => ({
      ...item,
      sortOrder: index + 1,
    })),
  );
}

export function moveVisit(
  snapshot: WorkspaceSnapshot,
  id: string,
  offset: -1 | 1,
): WorkspaceSnapshot {
  const visit = snapshot.itinerary.find((item) => item.id === id);
  if (!visit) return snapshot;
  const items = orderVisits(snapshot.itinerary, visit.dayId);
  const index = items.findIndex((item) => item.id === id);
  const target = index + offset;
  if (target < 0 || target >= items.length) return snapshot;
  [items[index], items[target]] = [items[target]!, items[index]!];
  return {
    ...snapshot,
    itinerary: [
      ...snapshot.itinerary.filter((item) => item.dayId !== visit.dayId),
      ...items.map((item, position) => ({ ...item, sortOrder: position + 1 })),
    ],
  };
}

export function tripPeriodText(
  trip: WorkspaceSnapshot['trip'],
  locale: string,
): string {
  if (trip.dateMode === 'undated' || !trip.startDate || !trip.endDate)
    return '';
  const format = (date: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00Z`));
  return `${format(trip.startDate)} — ${format(trip.endDate)}`;
}
