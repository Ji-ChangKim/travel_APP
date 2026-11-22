import type { WorkspaceSnapshot } from '@wherego/domain';
import { calendarDateSchema } from '@wherego/validation';

export type PlannerDaySelectionIssue =
  | 'invalid-now'
  | 'invalid-timezone'
  | 'invalid-day-date'
  | 'local-date-unavailable';

export type PlannerDaySelection = {
  dayId: string;
  localToday: string | null;
  reason: 'previous' | 'today' | 'first' | 'undated' | 'empty';
  issue: PlannerDaySelectionIssue | null;
};

// 새 화면을 여는 순간만 계산한다. 기존 선택과 복구 중인 초안을 시계 변화로 옮기지 않는다.
export function selectPlannerInitialDay(
  snapshot: Pick<WorkspaceSnapshot, 'trip' | 'days'>,
  now: Date,
  previousDayId?: string,
): PlannerDaySelection {
  const previous = snapshot.days.find((day) => day.id === previousDayId);
  const fallback: PlannerDaySelection = {
    dayId: previous?.id || snapshot.days[0]?.id || '',
    localToday: null,
    reason: previous ? 'previous' : snapshot.days.length ? 'first' : 'empty',
    issue: null,
  };
  if (!snapshot.days.length) return fallback;
  if (snapshot.trip.dateMode === 'undated')
    return { ...fallback, reason: previous ? 'previous' : 'undated' };
  if (!Number.isFinite(now.getTime()))
    return { ...fallback, issue: 'invalid-now' };
  if (
    snapshot.days.some(
      (day) => !calendarDateSchema.safeParse(day.tripDate).success,
    ) ||
    new Set(snapshot.days.map((day) => day.tripDate)).size !==
      snapshot.days.length
  )
    return { ...fallback, issue: 'invalid-day-date' };
  // undefined/빈 값은 Intl이 기기 시간대로 대신 계산할 수 있어 명시적으로 거절한다.
  if (typeof snapshot.trip.timezone !== 'string' || !snapshot.trip.timezone)
    return { ...fallback, issue: 'invalid-timezone' };

  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: snapshot.trip.timezone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
  } catch (error) {
    return {
      ...fallback,
      issue:
        error instanceof RangeError
          ? 'invalid-timezone'
          : 'local-date-unavailable',
    };
  }
  const part = (type: 'year' | 'month' | 'day') =>
    parts.find((item) => item.type === type)?.value;
  const year = part('year');
  const month = part('month');
  const day = part('day');
  const localToday =
    year && month && day ? `${year.padStart(4, '0')}-${month}-${day}` : null;
  if (!localToday || !calendarDateSchema.safeParse(localToday).success)
    return { ...fallback, issue: 'local-date-unavailable' };
  if (previous) return { ...fallback, localToday };
  const today = snapshot.days.find((item) => item.tripDate === localToday);
  return {
    ...fallback,
    dayId: today?.id || fallback.dayId,
    localToday,
    reason: today ? 'today' : 'first',
  };
}
