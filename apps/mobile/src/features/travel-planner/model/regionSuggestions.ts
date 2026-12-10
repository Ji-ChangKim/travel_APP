import { placeName } from '@/features/localization/translate';
import names from '@/features/localization/messages.json';
import { countryDefaults } from '@/features/workspace/planning/model/countries';
import {
  cityTimezones,
  countryCities,
} from '@/features/workspace/planning/model/destinationCatalog';

type Region = {
  country: string;
  city: string;
  timezone: string;
  aliases?: string[];
  selected?: boolean;
};
const translations: Record<string, string[]> = names;

// 시간대는 카탈로그가 정한다. 목적지 목록에는 표시하지 않는다.
export function plannerDestinationOptions(
  locale: string,
  choices: readonly Region[],
  selected: Region,
) {
  const catalog = Object.entries(countryCities).flatMap(([country, cities]) =>
    cities.map((city) => ({
      country: placeName(country),
      city: placeName(city),
      timezone: cityTimezones[city] ?? countryDefaults(country).timezone,
      aliases: [
        country,
        city,
        ...(translations[country] ?? []),
        ...(translations[city] ?? []),
      ],
    })),
  );
  const unique = new Map<string, Region>();
  const identity = ({ country, city, timezone }: Region) =>
    JSON.stringify([country, city, timezone]);
  const selectedId = identity(selected);
  for (const row of [...catalog, ...choices, selected]) {
    if (!row.country || !row.city) continue;
    const id = identity(row);
    if (!unique.has(id))
      unique.set(id, { ...row, selected: id === selectedId });
  }
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  return [...unique.values()].sort(
    (a, b) =>
      collator.compare(a.country, b.country) ||
      collator.compare(a.city, b.city),
  );
}
