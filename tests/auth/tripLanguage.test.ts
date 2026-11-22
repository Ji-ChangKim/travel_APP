import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import catalog from '../../apps/mobile/src/features/localization/messages.json';
import { countryCities } from '../../apps/mobile/src/features/workspace/planning/model/destinationCatalog';
import { travelCountries } from '../../apps/mobile/src/features/workspace/planning/model/countries';

const dictionary = catalog as Record<string, string[]>;

// 번역문이 영어·일본어 두 칸을 모두 채웠는지 확인한다.
function assertTranslated(source: string) {
  const entry = dictionary[source];
  assert.ok(entry?.[0]?.trim(), `영어 번역 없음: ${source}`);
  assert.ok(entry?.[1]?.trim(), `일본어 번역 없음: ${source}`);
}

test('고를 수 있는 모든 나라와 도시는 세 언어로 표시된다', () => {
  for (const { country } of travelCountries) assertTranslated(country);
  for (const [country, cities] of Object.entries(countryCities)) {
    assertTranslated(country);
    cities.forEach(assertTranslated);
  }
});

test('도시 가이드의 모든 본문은 세 언어로 표시된다', () => {
  // 가이드 모듈은 사진을 함께 불러오므로 원문 문자열만 읽어 대조한다.
  const source = readFileSync(
    'apps/mobile/src/features/workspace/community/model/cityGuides.ts',
    'utf8',
  ).split('// URL로 전달된')[0]!;
  const texts = [...source.matchAll(/'([^'\n]*[가-힣][^'\n]*)'/g)];
  assert.ok(texts.length > 200);
  for (const [, text] of texts) assertTranslated(text!);
});
