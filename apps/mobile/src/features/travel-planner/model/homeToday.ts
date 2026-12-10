import type {
  WorkspaceDay,
  WorkspaceSchedule,
  WorkspaceSnapshot,
} from '@wherego/domain';
import { selectPlannerInitialDay } from './plannerToday';

export type TodayPlan = {
  day: WorkspaceDay;
  totalDays: number;
  visits: WorkspaceSchedule[];
};

// 홈 '여행 중' 카드: 여행지 시간대로 오늘이 여행 DAY 중 하나일 때만 그날 장소를 순서대로 준다.
// 날짜 미정·기간 밖·날짜 오류면 null이라 카드를 보여 주지 않는다.
export function todayPlan(
  snapshot: Pick<WorkspaceSnapshot, 'trip' | 'days' | 'itinerary'>,
  now: Date,
): TodayPlan | null {
  const selection = selectPlannerInitialDay(snapshot, now);
  if (selection.reason !== 'today') return null;
  const day = snapshot.days.find((item) => item.id === selection.dayId);
  if (!day) return null;
  return {
    day,
    totalDays: snapshot.days.length,
    visits: snapshot.itinerary
      .filter((visit) => visit.dayId === day.id)
      .sort((left, right) => left.sortOrder - right.sortOrder),
  };
}
