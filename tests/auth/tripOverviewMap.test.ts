import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overviewMap } from '../../apps/mobile/src/features/travel-planner/model/overviewMap';
import { adjacentMapVisits } from '../../apps/mobile/src/features/travel-planner/model/mapVisitOrder';

test('방문 순서 점선은 1→2와 4→5만 잇고 빠진 3은 건너뛰지 않는다', () => {
  const points = [1, 2, 4, 5].map((ordinal) => ({ ordinal }));
  assert.deepEqual(
    adjacentMapVisits(points).map(({ from, to }) => [from.ordinal, to.ordinal]),
    [
      [1, 2],
      [4, 5],
    ],
  );
});

function stop(
  id: string,
  latitude: number,
  longitude: number,
  googlePlaceId?: string,
) {
  return { id, title: id, location: { latitude, longitude }, googlePlaceId };
}

test('빈 DAY는 도시 원본 지도를 표시하고 임의의 방문 번호를 만들지 않는다', () => {
  for (const [city, country] of [
    ['삿포로', '일본'],
    ['Sapporo', 'Japan'],
    ['札幌', '日本'],
  ]) {
    const result = overviewMap(city!, country!, [], 360, 164);
    assert.equal(result.key, 'sapporo');
    assert.equal(result.cityCenter, true);
    assert.equal(result.pins.length, 0);
  }
  assert.equal(overviewMap('삿포로', '미국', [], 360, 164).key, 'world');
});

test('위치 없는 장소와 Google 장소를 제외해도 일정 순번·좌표 순서·터치 여백은 보존한다', () => {
  const stops = [
    stop('west', 43.055, 141.34),
    { ...stop('unknown', 0, 0), location: null },
    stop('google', 43.061, 141.35, 'google-id'),
    stop('east', 43.065, 141.36),
  ];
  for (const [w, h] of [
    [320, 164],
    [680, 320],
  ] as const) {
    const map = overviewMap('삿포로', '일본', stops, w, h);
    assert.equal(map.key, 'sapporo');
    assert.deepEqual(
      map.pins.map((p) => p.ordinal),
      [1, 4],
    );
    assert.ok(map.pins[0]!.x < map.pins[1]!.x);
    assert.ok(map.pins[0]!.y > map.pins[1]!.y);
    assert.ok(
      map.pins.every(
        (p) => p.x >= 24 && p.x <= w - 24 && p.y >= 24 && p.y <= h - 24,
      ),
    );
  }
});

test('도시 밖의 좌표도 원래 위치에 표시하고 날짜를 바꾸면 전날 핀을 비운다', () => {
  const stops = [stop('west', 40.7, -74.01), stop('east', 35.68, 139.76)];
  const map = overviewMap('서울', '대한민국', stops, 360, 164);
  assert.equal(map.key, 'world');
  assert.ok(
    map.pins.every((p) => Number.isFinite(p.x) && p.x > 0 && p.x < 360),
  );
  const noStops = overviewMap('서울', '대한민국', [], 360, 164);
  assert.equal(noStops.key, 'seoul');
  assert.deepEqual(noStops.pins, []);
});

test('큰 글자로 지도 출처가 두 줄이어도 방문 핀의 터치 영역을 가리지 않는다', () => {
  const stops = [stop('north', 43.077, 141.35), stop('south', 43.04, 141.348)];
  const map = overviewMap('삿포로', '일본', stops, 320, 216, 100);
  for (const pin of map.pins) {
    assert.ok(pin.y - 24 >= 0);
    assert.ok(pin.y + 24 <= 116);
  }
});
