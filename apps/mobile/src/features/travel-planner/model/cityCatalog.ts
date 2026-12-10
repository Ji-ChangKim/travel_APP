import type { PersistedTrip } from '@wherego/domain';
import { discoveryDestinations } from '@wherego/domain';
import type { AppLanguage } from '@/features/localization/localeModel';
import { tripCountdown, type TripCountdown } from './tripGroups';

export type CityKey = (typeof discoveryDestinations)[number]['key'];

// 여행지 소개 API(/public/discovery)가 쓰는 도시 키의 언어별 이름.
export const cityNames: Record<CityKey, Record<AppLanguage, string>> = {
  tokyo: { ko: '도쿄', en: 'Tokyo', ja: '東京' },
  osaka: { ko: '오사카', en: 'Osaka', ja: '大阪' },
  nagoya: { ko: '나고야', en: 'Nagoya', ja: '名古屋' },
  bangkok: { ko: '방콕', en: 'Bangkok', ja: 'バンコク' },
  shanghai: { ko: '상하이', en: 'Shanghai', ja: '上海' },
  taipei: { ko: '타이베이', en: 'Taipei', ja: '台北' },
  danang: { ko: '다낭', en: 'Da Nang', ja: 'ダナン' },
  singapore: { ko: '싱가포르', en: 'Singapore', ja: 'シンガポール' },
};

// 사용자가 직접 입력한 도시 이름을 소개 API 도시 키로 맞춘다. 맞는 도시가 없으면 null.
export function cityKeyFor(city: string): CityKey | null {
  const name = city.trim().toLocaleLowerCase();
  if (!name) return null;
  for (const [key, names] of Object.entries(cityNames) as [
    CityKey,
    Record<AppLanguage, string>,
  ][])
    if (
      Object.values(names).some((value) => value.toLocaleLowerCase() === name)
    )
      return key;
  return null;
}

export type MyCity = {
  city: string;
  country: string;
  key: CityKey | null;
  trip: PersistedTrip;
  countdown: TripCountdown;
};

// 홈 '나의 도시': 여행의 도시를 한 번씩만 보여 준다. 다가오는 여행이 있는 도시가 먼저이고
// 그 도시의 대표 여행은 가장 먼저 출발하는 여행이다. 나머지는 저장 목록 순서를 따른다.
export function myCities(
  trips: readonly PersistedTrip[],
  today: string,
): MyCity[] {
  const byCity = new Map<string, MyCity>();
  for (const trip of trips) {
    const city = trip.city.trim();
    if (!city) continue;
    const id = `${trip.country.trim()}|${city}`.toLocaleLowerCase();
    const candidate: MyCity = {
      city,
      country: trip.country.trim(),
      key: cityKeyFor(city),
      trip,
      countdown: tripCountdown(trip, today),
    };
    const current = byCity.get(id);
    if (
      !current ||
      (candidate.countdown &&
        (!current.countdown ||
          trip.startDate.localeCompare(current.trip.startDate) < 0))
    )
      byCity.set(id, candidate);
  }
  const list = [...byCity.values()];
  return [
    ...list
      .filter((item) => item.countdown)
      .sort((a, b) => a.trip.startDate.localeCompare(b.trip.startDate)),
    ...list.filter((item) => !item.countdown),
  ];
}
