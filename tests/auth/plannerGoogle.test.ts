import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  googleVisitFields,
  plannerGooglePlaceSchema,
} from '../../apps/mobile/src/features/travel-planner/model/googlePlace';

const display = {
  id: 'fixture-google-place',
  title: 'Google 표시용 장소 이름',
  address: 'Google 표시용 주소',
  location: { latitude: 35.6586, longitude: 139.7454 },
  attributions: [
    {
      provider: 'Fixture attribution',
      providerUri: 'https://source.example.invalid/place',
    },
  ],
};

test('Google 표시 자료의 이름·주소·좌표·출처를 사용자 검색어로 바꾸지 않는다', () => {
  const parsed = plannerGooglePlaceSchema.parse(display);
  assert.deepEqual(parsed, display);
  assert.notEqual(parsed.title, '사용자가 입력한 검색어');
});

test('Google 표시 자료의 누락 좌표와 null은 임의 위치로 대체하지 않는다', () => {
  const { location: _location, ...withoutLocation } = display;
  assert.equal(
    plannerGooglePlaceSchema.parse(withoutLocation).location,
    undefined,
  );
  assert.equal(
    plannerGooglePlaceSchema.parse({ ...display, location: null }).location,
    null,
  );
  assert.equal(
    plannerGooglePlaceSchema.parse({ ...display, address: '' }).address,
    '',
  );
});

test('표시용 좌표 경계는 허용하고 범위 밖·불완전 위치는 거절한다', () => {
  for (const location of [
    { latitude: -90, longitude: -180 },
    { latitude: 90, longitude: 180 },
  ])
    assert.equal(
      plannerGooglePlaceSchema.safeParse({ ...display, location }).success,
      true,
    );
  for (const location of [
    { latitude: 90.001, longitude: 0 },
    { latitude: 0, longitude: -180.001 },
    { latitude: Number.NaN, longitude: 0 },
    { latitude: 0, longitude: Infinity },
    { latitude: 35.6586 },
  ])
    assert.equal(
      plannerGooglePlaceSchema.safeParse({ ...display, location }).success,
      false,
    );
});

test('장소 ID와 표시 필드가 없거나 출처 링크가 실행 주소이면 응답을 거절한다', () => {
  for (const input of [
    { ...display, id: '../private' },
    { ...display, title: '' },
    { ...display, address: null },
    {
      ...display,
      attributions: [
        { provider: 'Unsafe', providerUri: 'javascript:alert(1)' },
      ],
    },
  ])
    assert.equal(plannerGooglePlaceSchema.safeParse(input).success, false);
});

test('DB용 방문 입력에는 선택한 장소 ID와 사용자 검색어만 전달하고 Google 표시 자료를 복사하지 않는다', () => {
  const place = plannerGooglePlaceSchema.parse(display);
  const userQuery = '  도쿄에서 가고 싶은 곳  ';
  const input = googleVisitFields(place.id, userQuery);
  assert.deepEqual(input, {
    title: '도쿄에서 가고 싶은 곳',
    address: '',
    location: null,
    googlePlaceId: display.id,
  });
  assert.deepEqual(Object.keys(input).sort(), [
    'address',
    'googlePlaceId',
    'location',
    'title',
  ]);
  const persisted = JSON.stringify(input);
  for (const providerValue of [
    place.title,
    place.address,
    'latitude',
    'longitude',
    place.attributions[0]!.provider,
    place.attributions[0]!.providerUri,
  ])
    assert.equal(persisted.includes(providerValue), false, providerValue);
  assert.deepEqual(place, display);
});

test('한국어·일본어·영어 검색어 원문은 DB 입력에서도 번역하거나 공급자 이름으로 교체하지 않는다', () => {
  for (const query of [
    '내가 정한 여행 장소',
    '自分で決めた旅行先',
    'My own place label',
  ]) {
    const input = googleVisitFields(display.id, ` ${query} `);
    assert.equal(input.title, query);
    assert.equal(input.googlePlaceId, display.id);
    assert.equal(input.address, '');
    assert.equal(input.location, null);
  }
});

test('검색어가 비어 있어도 Google 이름을 몰래 DB 입력의 기본값으로 쓰지 않는다', () => {
  const input = googleVisitFields(display.id, '   ');
  assert.equal(input.title, '');
  assert.notEqual(input.title, display.title);
  assert.equal(input.address, '');
  assert.equal(input.location, null);
});
