import {
  destinationForDay,
  tripDestinations,
  type TripDestination,
  type WorkspaceDay,
  type WorkspaceSnapshot,
  type WorkspaceSchedule,
  type PersistedTripInput,
} from '@wherego/domain';
import {
  plannerSaveSchema,
  tripDestinationsSchema,
  type PlannerSaveInput,
} from '@wherego/validation';
import { selectPlannerInitialDay } from './plannerToday';

// 기존 단일 도시 여행도 사용자가 도시를 추가하는 순간에만 명시적인 도시 ID를 부여한다.
export function assignPlannerCity(
  snapshot: WorkspaceSnapshot,
  dayId: string,
  region: Omit<TripDestination, 'id'>,
  identify: () => string,
): WorkspaceSnapshot {
  if (!snapshot.days.some((day) => day.id === dayId))
    throw new Error('DAY_NOT_FOUND');
  const cities =
    snapshot.trip.destinations ??
    tripDestinations(snapshot.trip).map((city) => ({
      ...city,
      id: identify(),
    }));
  const same = cities.find(
    (item) =>
      item.country.toLowerCase() === region.country.toLowerCase() &&
      item.city.toLowerCase() === region.city.toLowerCase(),
  );
  const selected = same || { ...region, id: identify() };
  const destinations = tripDestinationsSchema.parse(
    same ? cities : [...cities, selected],
  );
  return {
    ...snapshot,
    trip: { ...snapshot.trip, destinations },
    days: snapshot.days.map((day) => ({
      ...day,
      destinationId:
        day.id === dayId
          ? selected.id
          : day.destinationId || destinations[0]!.id,
    })),
  };
}

export function plannerInput(snapshot: WorkspaceSnapshot): PlannerSaveInput {
  const { title, country, city, timezone, startDate, endDate } = snapshot.trip;
  return plannerSaveSchema.parse({
    trip: {
      title,
      country,
      city,
      timezone,
      ...(snapshot.trip.destinations
        ? { destinations: snapshot.trip.destinations }
        : {}),
      startDate,
      endDate,
      dateMode: snapshot.trip.dateMode || 'fixed',
      dayCount: snapshot.days.length,
    },
    days: snapshot.days.map((day) =>
      snapshot.trip.destinations && !day.destinationId
        ? { ...day, destinationId: snapshot.trip.destinations[0]!.id }
        : day,
    ),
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

// Figma 06 날짜 선택 요약: 확정 날짜 여행에서 출발 요일과 박·일 수를 한 줄로 보여 준다.
export function formatPeriodSummary(
  period: {
    dateMode?: 'fixed' | 'undated';
    startDate: string;
    dayCount: number;
  },
  locale: 'ko' | 'ja' | 'en',
): string {
  if (
    period.dateMode === 'undated' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(period.startDate)
  )
    return '';
  const timestamp = Date.parse(`${period.startDate}T12:00:00Z`);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== period.startDate
  )
    return '';
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(timestamp));
  const days = Math.max(1, Math.trunc(period.dayCount));
  const nights = Math.max(0, days - 1);
  if (locale === 'ja')
    return nights > 0
      ? `${weekday}出発 · ${nights}泊${days}日`
      : `${weekday}出発 · 日帰り`;
  if (locale === 'en')
    return nights > 0
      ? `Departs ${weekday} · ${nights}N ${days}D`
      : `Departs ${weekday} · 1 day`;
  return nights > 0
    ? `${weekday} 출발 · ${nights}박 ${days}일`
    : `${weekday} 출발 · 당일치기`;
}

// 지도 탭에서 선택한 DAY와 지도 핀·경로·방문 목록이 항상 같은 날을 가리키도록 맞춘다.
export function selectMapTabDay(
  snapshot: WorkspaceSnapshot,
  chosenDayId: string,
  now: Date = new Date(),
): {
  day: WorkspaceDay | undefined;
  visits: WorkspaceSchedule[];
  destination: { country: string; city: string; timezone: string };
} {
  const initialId = selectPlannerInitialDay(snapshot, now).dayId;
  const day =
    snapshot.days.find((item) => item.id === chosenDayId) ||
    snapshot.days.find((item) => item.id === initialId) ||
    snapshot.days[0];
  const visits = day ? orderVisits(snapshot.itinerary, day.id) : [];
  const destination = day
    ? destinationForDay(snapshot, day.id)
    : {
        country: snapshot.trip.country,
        city: snapshot.trip.city,
        timezone: snapshot.trip.timezone,
      };
  return { day, visits, destination };
}
