import type { WorkspaceSnapshot } from '@wherego/domain';
import { reviewedTravelLegs } from '@wherego/domain';
import type { PlannerSaveInput } from './planner';
import { plannerSaveSchema } from './planner';
import { tripDestinationsSchema } from './foundation';
import { changed, rejectRequest, type Change } from './workspaceModelCore';

// 일정만 원자적으로 교체한다. 영수증·비용·사진이 연결된 방문/날짜를 조용히 지우지 않는다.
export function savePlanner(
  snapshot: WorkspaceSnapshot,
  value: PlannerSaveInput,
): Change {
  const input = plannerSaveSchema.parse(value);
  // 도시 목록을 보내지 않는 이전 앱의 저장에서도 이미 배정한 도시를 보존한다.
  if (!input.trip.destinations && snapshot.trip.destinations?.length) {
    const oldDestinations = snapshot.trip.destinations;
    input.trip.destinations = tripDestinationsSchema.parse(
      oldDestinations.map((city, index) =>
        index === 0
          ? {
              ...city,
              country: input.trip.country,
              city: input.trip.city,
              timezone: input.trip.timezone,
            }
          : city,
      ),
    );
    const previousDays = new Map(
      snapshot.days.map((day) => [day.id, day.destinationId]),
    );
    input.days = input.days.map((day) => ({
      ...day,
      destinationId:
        day.destinationId || previousDays.get(day.id) || oldDestinations[0]!.id,
    }));
    if (!plannerSaveSchema.safeParse(input).success)
      return rejectRequest('VALIDATION_FAILED');
  }
  if (
    input.trip.destinations?.some(
      (destination) => destination.id === snapshot.trip.id,
    )
  )
    return rejectRequest('VALIDATION_FAILED');
  const visits = new Set(input.itinerary.map((item) => item.id));
  const days = new Set(input.days.map((item) => item.id));
  const protectedVisits = [
    ...snapshot.receipts.map((item) => item.scheduleId),
    ...snapshot.media.map((item) => item.scheduleId),
    ...snapshot.expenses.map((item) => item.scheduleId),
  ].filter((id): id is string => Boolean(id));
  if (
    protectedVisits.some((id) => !visits.has(id)) ||
    snapshot.expenses.some((item) => item.dayId && !days.has(item.dayId))
  )
    return rejectRequest('VALIDATION_FAILED');
  if (
    snapshot.receipts.some((receipt) => {
      const visit = input.itinerary.find(
        (item) => item.id === receipt.scheduleId,
      );
      return (
        !visit ||
        input.days.find((day) => day.id === visit.dayId)?.tripDate !==
          receipt.date
      );
    })
  )
    return rejectRequest('VALIDATION_FAILED');
  // 다른 원문·연결 정보는 서버 저장본에서 보존하고 클라이언트가 허용된 일정 값만 바꾼다.
  const itinerary = input.itinerary.map((item) => ({
    ...snapshot.itinerary.find((previous) => previous.id === item.id),
    ...item,
  }));
  const next = {
    ...snapshot,
    trip: { ...snapshot.trip, ...input.trip },
    days: input.days,
    itinerary,
    travelLegs: input.travelLegs || snapshot.travelLegs || [],
  };
  return changed(snapshot, { ...next, travelLegs: reviewedTravelLegs(next) });
}
