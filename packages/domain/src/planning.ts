import type { PersistedTrip } from './foundation';
import type { WorkspaceSnapshot } from './workspace';

export interface TripDestination {
  id: string;
  country: string;
  city: string;
  timezone: string;
}

export type TravelMode = 'WALK' | 'DRIVE' | 'TRANSIT';
export interface TravelLeg {
  review?: TransitReview;
  dayId: string;
  fromScheduleId: string;
  toScheduleId: string;
  mode: TravelMode;
}
export interface TransitReview {
  status: 'unchecked' | 'sourceChecked' | 'needsRecheck';
  sourceUrl: string;
  sourceLabel: string;
  travelMinutes: number | null;
  walkingMinutes: number | null;
  waitingMinutes: number | null;
  transferMinutes: number | null;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number | null;
  checkedAt: string | null;
  forDate: string;
  basis: string;
  memo: string;
}

// 사용자 확인이 어떤 이용일·장소·시각·하루 조건을 대상으로 했는지 비교한다. 인증 증거가 아니다.
export function travelReviewBasis(
  snapshot: WorkspaceSnapshot,
  leg: TravelLeg,
): string {
  const fields = (id: string) => {
    const item = snapshot.itinerary.find((visit) => visit.id === id);
    return item
      ? [
          item.id,
          item.title,
          item.address,
          item.location,
          item.timeSlot,
          item.durationMinutes,
        ]
      : null;
  };
  const day = snapshot.days.find((item) => item.id === leg.dayId);
  return JSON.stringify([
    snapshot.trip.timezone,
    day?.tripDate,
    day?.conditions,
    fields(leg.fromScheduleId),
    fields(leg.toScheduleId),
    leg.mode,
  ]);
}

export function reviewedTravelLegs(snapshot: WorkspaceSnapshot): TravelLeg[] {
  return (snapshot.travelLegs || [])
    .filter((leg) => validTravelLeg(snapshot, leg))
    .map((leg) => {
      if (!leg.review || leg.review.status !== 'sourceChecked') return leg;
      const day = snapshot.days.find((item) => item.id === leg.dayId);
      return !day?.tripDate ||
        leg.review.forDate !== day.tripDate ||
        leg.review.basis !== travelReviewBasis(snapshot, leg)
        ? { ...leg, review: { ...leg.review, status: 'needsRecheck' } }
        : leg;
    });
}

// 이전 여행도 임의 UUID를 만들지 않고 같은 대표 여행지로 읽는다.
export function tripDestinations(trip: PersistedTrip): TripDestination[] {
  return trip.destinations?.length
    ? trip.destinations
    : [
        {
          id: trip.id,
          country: trip.country,
          city: trip.city,
          timezone: trip.timezone,
        },
      ];
}

export function destinationForDay(
  snapshot: WorkspaceSnapshot,
  dayId: string,
): TripDestination {
  const destinations = tripDestinations(snapshot.trip);
  return (
    destinations.find(
      (destination) =>
        destination.id ===
        snapshot.days.find((day) => day.id === dayId)?.destinationId,
    ) || destinations[0]!
  );
}

// 장소를 옮기거나 순서를 바꾼 뒤 이전 구간을 다른 구간으로 재사용하지 않는다.
export function validTravelLeg(
  snapshot: WorkspaceSnapshot,
  leg: TravelLeg,
): boolean {
  const items = snapshot.itinerary
    .filter((item) => item.dayId === leg.dayId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const from = items.findIndex((item) => item.id === leg.fromScheduleId);
  return from >= 0 && items[from + 1]?.id === leg.toScheduleId;
}
