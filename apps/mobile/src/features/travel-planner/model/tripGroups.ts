import type { PersistedTrip } from '@wherego/domain';
import { calendarDateSchema } from '@wherego/validation';

// 기기 날짜를 YYYY-MM-DD로 바꾼다. 여행 날짜는 달력 날짜로 저장돼 시간대 변환을 하지 않는다.
export function localToday(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export type TripGroups = {
  upcoming: PersistedTrip[];
  undated: PersistedTrip[];
  past: PersistedTrip[];
};

// 날짜가 확정된 여행만 기간으로 나눈다. 날짜가 없거나 형식이 잘못되면 '날짜 미정'에 둔다.
function datedTrip(trip: PersistedTrip): boolean {
  return (
    trip.dateMode !== 'undated' &&
    calendarDateSchema.safeParse(trip.startDate).success &&
    calendarDateSchema.safeParse(trip.endDate).success
  );
}

// 내 여행 목록: 다가오는(진행 중 포함) 여행은 출발이 가까운 순, 지난 여행은 최근에 끝난 순.
export function groupTrips(
  trips: readonly PersistedTrip[],
  today: string,
): TripGroups {
  const dated = trips.filter(datedTrip);
  return {
    upcoming: dated
      .filter((trip) => trip.endDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    undated: trips.filter((trip) => !datedTrip(trip)),
    past: dated
      .filter((trip) => trip.endDate < today)
      .sort((a, b) => b.endDate.localeCompare(a.endDate)),
  };
}

// 달력 날짜 사이의 일수. 시간대 영향을 없애려고 UTC 정오로 계산한다.
function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T12:00:00Z`);
  const end = Date.parse(`${to}T12:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

export type TripCountdown =
  | { kind: 'before'; days: number }
  | { kind: 'today' }
  | { kind: 'during' }
  | null;

// 다가오는 여행의 D-day. 날짜 미정·지난 여행은 null이다.
export function tripCountdown(
  trip: PersistedTrip,
  today: string,
): TripCountdown {
  if (!datedTrip(trip) || trip.endDate < today) return null;
  const days = daysBetween(today, trip.startDate);
  if (days > 0) return { kind: 'before', days };
  if (days === 0) return { kind: 'today' };
  return { kind: 'during' };
}
