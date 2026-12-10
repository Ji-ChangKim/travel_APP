import {
  destinationForDay,
  type WorkspaceSnapshot,
  type WorkspaceSchedule,
} from '@wherego/domain';
import type { AppLanguage } from '@/features/localization/localeModel';
import { cityKeyFor } from './cityCatalog';

const japanNames = ['일본', '日本', 'japan'];

const stops = [
  {
    name: { ko: '도톤보리 에비스바시', ja: '道頓堀 戎橋', en: 'Ebisu Bridge' },
    address: '大阪市中央区道頓堀1丁目6',
    location: { latitude: 34.66906, longitude: 135.50138 },
  },
  {
    name: { ko: '호젠지요코초', ja: '法善寺横丁', en: 'Hozenji Yokocho Alley' },
    address: '大阪市中央区難波1丁目付近',
    location: { latitude: 34.66806, longitude: 135.50278 },
  },
] as const;

export const osakaStarterNames = (language: AppLanguage) =>
  stops.map((stop) => stop.name[language]);

export function canAddOsakaStarter(snapshot: WorkspaceSnapshot, dayId: string) {
  const day = snapshot.days.find((item) => item.id === dayId);
  if (day?.dayNumber !== 1) return false;
  const { city, country } = destinationForDay(snapshot, dayId);
  return (
    cityKeyFor(city.normalize('NFKC')) === 'osaka' &&
    japanNames.includes(country.normalize('NFKC').trim().toLowerCase()) &&
    !snapshot.itinerary.some((visit) => visit.dayId === dayId)
  );
}

export function addOsakaStarter(
  snapshot: WorkspaceSnapshot,
  dayId: string,
  language: AppLanguage,
  createId: () => string,
): WorkspaceSnapshot {
  // 실제 초안을 다시 확인해 연속 터치와 기존 일정 덮어쓰기를 막는다.
  if (!canAddOsakaStarter(snapshot, dayId)) return snapshot;
  const visits: WorkspaceSchedule[] = stops.map((stop, index) => ({
    id: createId(),
    dayId,
    title: stop.name[language],
    address: stop.address,
    location: { ...stop.location },
    type: 'PLACE',
    sortOrder: index + 1,
    timeSlot: null,
    durationMinutes: null,
    memo: null,
  }));
  return { ...snapshot, itinerary: [...snapshot.itinerary, ...visits] };
}
