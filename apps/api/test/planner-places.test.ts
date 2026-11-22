import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hono } from 'hono';
import { getGooglePlace, searchPlaces } from '../src/features/places/places';
import { renderError } from '../src/shared/errors';
import type { ApiEnvironment } from '../src/shared/types';

const providerKey = 'fixture-planner-provider-key';
const env = { GOOGLE_PLACES_API_KEY: providerKey };
const providerPlace = {
  id: 'fixture-place-1',
  displayName: { text: '検証用の場所' },
  formattedAddress: '検証用の住所 1-2-3',
  location: { latitude: 35.6586, longitude: 139.7454 },
  attributions: [
    {
      provider: 'Fixture source',
      providerUri: 'https://source.example.invalid/place',
    },
  ],
};

// 실제 DB·Google에 연결하지 않고 공급자 요청과 응답 검증만 실행한다.
function providerBoundary(
  respond: (request: Request) => Response | Promise<Response>,
) {
  const requests: Request[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    return respond(request);
  };
  const app = new Hono<ApiEnvironment>()
    .use('*', async (c, next) => {
      c.env = {
        ...c.env,
        DB: {
          prepare() {
            return {
              bind() {
                return {
                  async first() {
                    return { hits: 1 };
                  },
                };
              },
            };
          },
        } as unknown as D1Database,
      };
      return next();
    })
    .get('/search', searchPlaces.bind(null, fetcher))
    .get('/details/:placeId', getGooglePlace.bind(null, fetcher))
    .onError(renderError);
  return { app, requests };
}

test('MVP Google 검색은 이름·주소·좌표·출처를 실제 응답 파서로 반환한다', async () => {
  const { app, requests } = providerBoundary(() =>
    Response.json({ places: [providerPlace] }),
  );
  const response = await app.request(
    '/search?q=%EB%8F%84%EC%BF%84%20%ED%83%80%EC%9B%8C&language=ko',
    {},
    env,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { data: unknown };
  assert.deepEqual(body.data, [
    {
      id: providerPlace.id,
      title: providerPlace.displayName.text,
      address: providerPlace.formattedAddress,
      location: providerPlace.location,
      attributions: providerPlace.attributions,
    },
  ]);
  assert.equal(requests.length, 1);
  const request = requests[0]!;
  assert.equal(request.method, 'POST');
  assert.equal(
    request.url,
    'https://places.googleapis.com/v1/places:searchText',
  );
  assert.equal(request.headers.get('X-Goog-Api-Key'), providerKey);
  assert.equal(
    request.headers
      .get('X-Goog-FieldMask')
      ?.split(',')
      .includes('places.location'),
    true,
  );
  assert.equal(request.headers.get('X-Goog-FieldMask')?.includes('*'), false);
  assert.equal(JSON.stringify(body).includes(providerKey), false);
  assert.equal(request.redirect, 'manual');
});

test('MVP Google 상세는 선택한 장소의 이름·주소·좌표를 반환하고 location 필드를 요청한다', async () => {
  const { app, requests } = providerBoundary(() =>
    Response.json(providerPlace),
  );
  const response = await app.request(
    `/details/${providerPlace.id}?language=ja`,
    {},
    env,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { data: unknown };
  assert.deepEqual(body.data, {
    id: providerPlace.id,
    title: providerPlace.displayName.text,
    address: providerPlace.formattedAddress,
    location: providerPlace.location,
    attributions: providerPlace.attributions,
  });
  assert.equal(
    requests[0]!.headers.get('X-Goog-FieldMask'),
    'id,displayName,formattedAddress,location,attributions',
  );
  assert.equal(requests[0]!.method, 'GET');
  assert.equal(
    requests[0]!.url,
    `https://places.googleapis.com/v1/places/${providerPlace.id}?languageCode=ja`,
  );
  assert.equal(JSON.stringify(body).includes(providerKey), false);
});

test('KR·JP·EN과 기본 언어는 Google 검색·상세의 languageCode로 전달한다', async () => {
  for (const language of ['ko', 'ja', 'en', undefined]) {
    const { app, requests } = providerBoundary((request) =>
      Response.json(request.method === 'POST' ? { places: [] } : providerPlace),
    );
    const query = language ? `&language=${language}` : '';
    const search = await app.request(`/search?q=Tokyo${query}`, {}, env);
    const details = await app.request(
      `/details/${providerPlace.id}${language ? `?language=${language}` : ''}`,
      {},
      env,
    );
    assert.equal(search.status, 200);
    assert.equal(details.status, 200);
    assert.equal(
      ((await requests[0]!.json()) as { languageCode: string }).languageCode,
      language || 'ko',
    );
    assert.equal(
      new URL(requests[1]!.url).searchParams.get('languageCode'),
      language || 'ko',
    );
  }
});

test('지원하지 않는 언어는 공급자를 호출하지 않고 입력 오류로 반환한다', async () => {
  for (const path of [
    '/search?q=Tokyo&language=jp',
    `/details/${providerPlace.id}?language=zh`,
  ]) {
    const { app, requests } = providerBoundary(() =>
      Response.json(providerPlace),
    );
    const response = await app.request(path, {}, env);
    assert.equal(response.status, 422);
    assert.equal(requests.length, 0);
  }
});

test('주소나 좌표가 없는 Google 응답을 가짜 주소·위치로 채우지 않는다', async () => {
  for (const path of ['/search?q=Tokyo', `/details/${providerPlace.id}`]) {
    const place = {
      id: providerPlace.id,
      displayName: providerPlace.displayName,
    };
    const { app } = providerBoundary((request) =>
      Response.json(request.method === 'POST' ? { places: [place] } : place),
    );
    const response = await app.request(path, {}, env);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { data: unknown };
    const result = path.startsWith('/search')
      ? (body.data as unknown[])[0]
      : body.data;
    assert.deepEqual(result, {
      id: providerPlace.id,
      title: providerPlace.displayName.text,
      address: '',
      location: null,
      attributions: [],
    });
  }
});

test('Google 좌표의 경계값은 보존하고 범위 밖·불완전 좌표는 공개 응답에서 거절한다', async () => {
  for (const location of [
    { latitude: -90, longitude: -180 },
    { latitude: 90, longitude: 180 },
    { latitude: 90.0001, longitude: 0 },
    { latitude: 0, longitude: -180.0001 },
    { latitude: 35.6586 },
    { latitude: null, longitude: 139.7454 },
  ]) {
    const expectedValid =
      typeof location.latitude === 'number' &&
      typeof location.longitude === 'number' &&
      Math.abs(location.latitude) <= 90 &&
      Math.abs(location.longitude) <= 180;
    for (const path of ['/search?q=Tokyo', `/details/${providerPlace.id}`]) {
      const place = { ...providerPlace, location };
      const { app } = providerBoundary((request) =>
        Response.json(request.method === 'POST' ? { places: [place] } : place),
      );
      const response = await app.request(path, {}, env);
      assert.equal(
        response.status,
        expectedValid ? 200 : 503,
        `${path}: ${JSON.stringify(location)}`,
      );
      if (!expectedValid)
        assert.equal(
          ((await response.json()) as { error: { code: string } }).error.code,
          'BACKEND_UNAVAILABLE',
        );
    }
  }
});

test('Google 오류 본문·파손된 응답·네트워크 예외의 원문과 키를 앱에 노출하지 않는다', async () => {
  const privateText = `upstream diagnostic ${providerKey}`;
  const responses = [
    () => new Response(privateText, { status: 403 }),
    () => new Response(privateText, { status: 500 }),
    () => new Response(privateText, { status: 200 }),
    () => {
      throw new Error(privateText);
    },
  ];
  for (const respond of responses) {
    for (const path of ['/search?q=Tokyo', `/details/${providerPlace.id}`]) {
      const { app } = providerBoundary(respond);
      const response = await app.request(path, {}, env);
      assert.equal(response.status, 503);
      const body = (await response.json()) as { error: { code: string } };
      assert.equal(body.error.code, 'BACKEND_UNAVAILABLE');
      assert.equal(JSON.stringify(body).includes(privateText), false);
      assert.equal(JSON.stringify(body).includes(providerKey), false);
    }
  }
});

test('Google 키가 없으면 검색·상세의 공급자 요청을 만들지 않는다', async () => {
  for (const path of ['/search?q=Tokyo', `/details/${providerPlace.id}`]) {
    const { app, requests } = providerBoundary(() =>
      Response.json(providerPlace),
    );
    const response = await app.request(path, {}, {});
    assert.equal(response.status, 503);
    assert.equal(
      ((await response.json()) as { error: { code: string } }).error.code,
      'CONFIGURATION_REQUIRED',
    );
    assert.equal(requests.length, 0);
  }
});
