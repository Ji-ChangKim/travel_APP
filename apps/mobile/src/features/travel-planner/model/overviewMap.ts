import type { WorkspaceSchedule } from '@wherego/domain';
import atlas from '../../../../assets/maps/overview/index.json';

type Location = NonNullable<WorkspaceSchedule['location']>;
type MapVisit = Pick<
  WorkspaceSchedule,
  'id' | 'title' | 'location' | 'googlePlaceId'
>;
type Plate = Pick<
  (typeof atlas)[number],
  'key' | 'zoom' | 'left' | 'top' | 'width' | 'height'
>;
type Point = { x: number; y: number };
const world: Plate = {
  key: 'world',
  zoom: 1,
  left: 0,
  top: 0,
  width: 1024,
  height: 1024,
};
const countries: Record<string, readonly string[]> = {
  KR: ['대한민국', '한국', 'South Korea', 'Korea', 'Republic of Korea', '韓国'],
  JP: ['일본', 'Japan', '日本'],
  US: [
    '미국',
    'USA',
    'US',
    'United States',
    'United States of America',
    'アメリカ',
    '米国',
  ],
  TH: ['태국', 'Thailand', 'タイ'],
  CN: ['중국', 'China', '中国'],
  TW: ['대만', 'Taiwan', '台湾'],
  VN: ['베트남', 'Vietnam', 'ベトナム'],
  SG: ['싱가포르', 'Singapore', 'シンガポール'],
};
const normalize = (name: string) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s.,]/gu, '');

// 오프라인 원본과 같은 투영으로 방문 좌표를 변환한다.
function project(location: Location, plate: Plate): Point {
  const pixels = 512 * 2 ** plate.zoom;
  const lat = Math.max(-85.05112878, Math.min(85.05112878, location.latitude));
  return {
    x: ((location.longitude + 180) / 360) * pixels - plate.left,
    y:
      ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) *
        pixels -
      plate.top,
  };
}

function contains(plate: Plate, location: Location) {
  const { x, y } = project(location, plate);
  return x >= 0 && x <= plate.width && y >= 0 && y <= plate.height;
}

// 뷰포트 끝에서 이미지의 빈 바깥쪽이 보이는 양을 줄이되, 방문 번호를 자르지 않는다.
function frameOffset(
  size: number,
  imageSize: number,
  center: number,
  first: number,
  last: number,
  endInset = 0,
) {
  const centered = (size - endInset) / 2 - center;
  const fill =
    imageSize < size
      ? (size - imageSize) / 2
      : Math.max(size - imageSize, Math.min(0, centered));
  return Number.isFinite(first)
    ? Math.min(size - endInset - 24 - last, Math.max(24 - first, fill))
    : fill;
}

export function overviewMap(
  city: string,
  country: string,
  visits: readonly MapVisit[],
  width: number,
  height: number,
  creditHeight = 0,
) {
  // Google 장소 좌표는 Google 지도에서만 표시한다. 제외한 방문의 DAY 번호는 계속 보존한다.
  const located = visits.flatMap((visit, index) => {
    const loc = visit.location;
    return !visit.googlePlaceId &&
      loc &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude) &&
      Math.abs(loc.latitude) <= 90 &&
      Math.abs(loc.longitude) <= 180
      ? [
          {
            id: visit.id,
            title: visit.title,
            ordinal: index + 1,
            location: loc,
          },
        ]
      : [];
  });
  const cityKey = normalize(city);
  const countryKey = normalize(country);
  const named = atlas.find(
    (item) =>
      [item.ko, item.en, item.ja].some((n) => normalize(n) === cityKey) &&
      (!countryKey ||
        [item.country, ...(countries[item.country] || [])].some(
          (n) => normalize(n) === countryKey,
        )),
  );
  const fits = (plate: Plate) =>
    located.every((visit) => contains(plate, visit.location));
  const nearby = located.length ? atlas.find(fits) : undefined;
  const plate = named && fits(named) ? named : nearby || world;
  const points = located.map((v) => ({
    ...project(v.location, plate),
    id: v.id,
    title: v.title,
    ordinal: v.ordinal,
  }));
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const base = Math.max(width / plate.width, height / plate.height);
  // 일정 핀이 모여 있으면 실제 지도 안에서만 확대한다. 잘린 영역의 도로나 방문 위치를 만들지 않는다.
  const zoom = points.length
    ? Math.min(
        (width - 50) / Math.max(1, maxX - minX),
        (height - creditHeight - 52) / Math.max(1, maxY - minY),
        Math.max(base, plate === world ? 2 : 1.6),
      )
    : plate === world
      ? width / plate.width
      : base;
  const centerX = points.length ? (minX + maxX) / 2 : plate.width / 2;
  const centerY = points.length
    ? (minY + maxY) / 2
    : plate === world
      ? plate.height * 0.43
      : plate.height / 2;
  const left = frameOffset(
    width,
    plate.width * zoom,
    centerX * zoom,
    minX * zoom,
    maxX * zoom,
  );
  const top = frameOffset(
    height,
    plate.height * zoom,
    centerY * zoom,
    minY * zoom,
    maxY * zoom,
    creditHeight,
  );
  return {
    key: plate.key,
    named: Boolean(named && plate === named),
    cityCenter: !points.length && plate !== world,
    image: {
      left,
      top,
      width: plate.width * zoom,
      height: plate.height * zoom,
    },
    pins: points.map((p) => ({
      ...p,
      x: p.x * zoom + left,
      y: p.y * zoom + top,
    })),
  };
}
