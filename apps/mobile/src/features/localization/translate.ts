import { getLanguage } from './localeState';
import { interpolate } from './localeModel';
import catalog from './messages.json';

const ENGLISH_SINGULAR_NOUNS: Record<string, string> = {
  items: 'item',
  schedules: 'schedule',
  activities: 'activity',
  days: 'day',
  nights: 'night',
  places: 'place',
  photos: 'photo',
  trips: 'trip',
  expenses: 'expense',
  companions: 'companion',
  footprints: 'footprint',
  characters: 'character',
  posts: 'post',
  records: 'record',
  receipts: 'receipt',
  cities: 'city',
  checklists: 'checklist',
  memos: 'memo',
};

const ENGLISH_PLURAL_PATTERN = new RegExp(
  `\\b1 ((?:saved |selected |personal |shared |actual )?)(${Object.keys(ENGLISH_SINGULAR_NOUNS).join('|')})\\b`,
  'g',
);

export function formatEnglishPlurals(text: string): string {
  return text.replace(
    ENGLISH_PLURAL_PATTERN,
    (_match, modifier: string, pluralNoun: string) =>
      `1 ${modifier}${ENGLISH_SINGULAR_NOUNS[pluralNoun] ?? pluralNoun}`,
  );
}

// 앱이 소유한 고정 문구에만 명시적으로 호출한다. 사용자 기록에는 적용하지 않는다.
export function t(
  source: string,
  values?: Record<string, string | number>,
): string {
  const language = getLanguage();
  const entry = (catalog as Record<string, string[]>)[source];
  const interpolated = interpolate(
    language === 'ko' || !entry
      ? source
      : (entry[language === 'en' ? 0 : 1] ?? source),
    values,
  );
  return language === 'en' ? formatEnglishPlurals(interpolated) : interpolated;
}

// 앱 카탈로그에 있는 도시·나라 이름만 바꾸고, 사용자가 직접 입력한 이름은 그대로 둔다.
export function placeName(name?: string | null): string {
  return name ? t(name) : '';
}

// 여행 제목에 넣는 기간은 영어에서 헤더 한 줄에 들어가도록 짧게 쓴다.
export function shortTripPeriod(
  nights: string | number,
  days: string | number,
) {
  return getLanguage() === 'en'
    ? `${nights}N${days}D`
    : t('{p0}박 {p1}일', { p0: nights, p1: days });
}

// 앱이 자동으로 지은 여행 제목만 현재 언어로 보여 주고, 사용자가 쓴 제목은 그대로 둔다.
export function tripTitle(title: string): string {
  const period = title.match(/^(.+) (\d+)박 (\d+)일 여행$/);
  if (period)
    return t('{p0} {p1} 여행', {
      p0: placeName(period[1]),
      p1: shortTripPeriod(period[2]!, period[3]!),
    });
  const dayTrip = title.match(/^(.+) 당일치기 여행$/);
  return dayTrip
    ? t('{p0} {p1} 여행', { p0: placeName(dayTrip[1]), p1: t('당일치기') })
    : title;
}
