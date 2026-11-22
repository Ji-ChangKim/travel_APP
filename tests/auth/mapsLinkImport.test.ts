import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mapsSharePreview,
  mapsShareUrlSchema,
  resolveShortMapsUrl,
  sharedMapsPreview,
  sharedMapsUrl,
} from '@wherego/validation';

test('여행 중인 나라의 Google 지도 주소를 허용하고 다른 호스트는 거부한다', () => {
  for (const url of [
    'https://www.google.de/maps/place/Berlin',
    'https://www.google.com.au/maps/place/Giffin+Park',
    'https://www.google.co.th/maps/place/Bangkok',
    'https://maps.google.com/?q=Tokyo+Tower',
  ])
    assert.equal(mapsShareUrlSchema.safeParse(url).success, true, url);
  for (const url of [
    'https://www.google.com.evil.test/maps/a',
    'https://www.google.com./maps/a',
    'https://evil.test/maps/place/a',
    'https://www.google.de/search?q=a',
    'http://www.google.de/maps/place/a',
  ])
    assert.equal(mapsShareUrlSchema.safeParse(url).success, false, url);
});

test('실제 공유 주소에서 이름·주소·정확한 좌표를 읽는다', () => {
  const place = mapsSharePreview(
    new URL(
      'https://www.google.com.au/maps/place/Giffin+Park/@-27.4849472,153.0553098,17.99z/data=!4m5!3m4!1s0x0:0xf02a35bd72216a0!8m2!3d-27.4846323!4d153.0556007?shorturl=1',
    ),
  );
  assert.equal(place.query, 'Giffin Park');
  assert.equal(place.latitude, -27.4846323);
  assert.equal(place.longitude, 153.0556007);

  const city = mapsSharePreview(
    new URL(
      'https://www.google.de/maps/place/New+York+City,+New+York,+USA/@40.7033127,-73.979681,11z/data=!3m1!4b1',
    ),
  );
  assert.equal(city.query, 'New York City');
  assert.equal(city.address, 'New York, USA');
  assert.equal(city.latitude, 40.7033127);
});

test('이름 없이 좌표만 공유한 위치도 일정 후보로 만든다', () => {
  const pin = mapsSharePreview(
    new URL('https://www.google.com/maps?q=35.6586,139.7454'),
  );
  assert.equal(pin.query, '');
  assert.equal(pin.latitude, 35.6586);
  assert.equal(pin.longitude, 139.7454);
});

test('공유문의 장소 이름과 주소를 일정 후보에 우선 사용한다', () => {
  const text =
    '도쿄 타워\n4 Chome-2-8 Shibakoen, Minato City\nhttps://maps.app.goo.gl/abc123?g_st=ac';
  assert.equal(sharedMapsUrl(text), 'https://maps.app.goo.gl/abc123?g_st=ac');
  const place = sharedMapsPreview(
    text,
    new URL(
      'https://www.google.co.jp/maps/place/Tokyo+Tower/data=!3d35.6586!4d139.7454',
    ),
  );
  assert.equal(place.query, '도쿄 타워');
  assert.equal(place.address, '4 Chome-2-8 Shibakoen, Minato City');
  assert.equal(place.latitude, 35.6586);
});

test('단축 링크는 검증된 Google 지도 목적지로만 해석한다', async () => {
  const landing = (url: string) =>
    (async () => ({ url }) as Response) as unknown as typeof fetch;
  const short = new URL('https://maps.app.goo.gl/abc123');
  const place = 'https://www.google.co.th/maps/place/Wat+Arun';
  assert.equal((await resolveShortMapsUrl(short, landing(place))).href, place);
  const consent = `https://consent.google.com/m?continue=${encodeURIComponent(place)}`;
  assert.equal(
    (await resolveShortMapsUrl(short, landing(consent))).href,
    place,
  );
  await assert.rejects(
    resolveShortMapsUrl(short, landing('https://evil.test/maps/place/a')),
  );
});
