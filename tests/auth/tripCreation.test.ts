import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSupportedTimezone } from '../../packages/validation/src/foundation';
import { countryRegion } from '../../apps/mobile/src/features/workspace/planning/model/countryRegions';
import {
  searchCountries,
  travelCountries,
} from '../../apps/mobile/src/features/workspace/planning/model/countries';

const supportedValuesOf = Intl.supportedValuesOf;

test('초성 검색과 대륙·지역 분류는 같은 국가 카탈로그를 사용한다', () => {
  assert.ok(
    searchCountries('ㅂㅌㄴ').some((item) => item.country === '베트남'),
  );
  assert.ok(searchCountries('ㅇㅂ').some((item) => item.country === '일본'));
  assert.deepEqual(countryRegion('VN'), {
    continent: '아시아',
    region: '동남아',
  });
  assert.deepEqual(countryRegion('PL'), {
    continent: '유럽',
    region: '동유럽',
  });
  assert.deepEqual(
    travelCountries.filter(
      (item) => countryRegion(item.code).continent === '기타 지역',
    ),
    [],
  );
});

test('Intl.supportedValuesOf가 없는 Hermes 환경에서도 시간대 검증이 성공한다', (context) => {
  context.after(() => {
    return Object.defineProperty(Intl, 'supportedValuesOf', {
      value: supportedValuesOf,
    });
  });
  Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined });
  assert.equal(isSupportedTimezone('Asia/Tokyo'), true);
  assert.equal(isSupportedTimezone('UTC'), true);
  assert.equal(isSupportedTimezone('Wrong/Timezone'), false);
  assert.equal(isSupportedTimezone(''), false);
});
