import { z } from 'zod';

// 공유 주소는 HTTPS Google 지도와 지도 전용 단축 주소만 허용한다.
export function isGoogleMapsUrl(url: URL): boolean {
  // 사용자 정보·임의 포트·외부 호스트로 서버 요청이 이동하지 않게 한다.
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    ((url.hostname === 'maps.app.goo.gl' &&
      /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) ||
      (url.hostname === 'goo.gl' &&
        /^\/maps\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) ||
      (googleHost.test(url.hostname) &&
        (/^\/maps(?:\/|$)/.test(url.pathname) ||
          (url.hostname.startsWith('maps.') && url.pathname === '/'))))
  );
}

// 단축 주소는 여행 중인 나라의 Google 도메인(google.de, google.com.au 등)으로 이동한다.
const googleHost =
  /^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/;

// 서버나 기기가 목적지를 확인해야 하는 단축 주소인지 판별한다.
export function isShortMapsUrl(url: URL): boolean {
  return url.hostname === 'maps.app.goo.gl' || url.hostname === 'goo.gl';
}

// 기기에서 단축 주소를 따라가 검증된 Google 지도 주소만 돌려준다.
export async function resolveShortMapsUrl(
  url: URL,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<URL> {
  const response = await fetcher(url.href, { signal });
  const landed = new URL(response.url || url.href);
  // 동의 화면을 거치면 원래 목적지는 continue 값에 들어 있다.
  const target =
    landed.hostname === 'consent.google.com'
      ? landed.searchParams.get('continue') || ''
      : landed.href;
  return new URL(mapsShareUrlSchema.parse(target));
}

export const mapsShareUrlSchema = z
  .string()
  .trim()
  .max(4096)
  .url()
  .refine((value) => {
    // 파싱 가능한 URL만 정확한 호스트·경로 정책으로 검사한다.
    return validMapsUrl(value);
  }, 'Google Maps의 장소 공유 링크를 입력해 주세요.');

// React Native의 URL 구현에서도 잘못된 주소를 예외 없이 검증한다.
function validMapsUrl(value: string): boolean {
  // 지원되지 않는 URL 정적 메서드에 의존하지 않는다.
  try {
    // URL 파싱 결과에 정확한 Google 호스트 정책을 적용한다.
    return isGoogleMapsUrl(new URL(value));
  } catch {
    // 잘못된 주소는 검증 실패로 반환한다.
    return false;
  }
}

export const mapsSharePreviewSchema = z
  .object({
    query: z.string().trim().max(200),
    googlePlaceId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,200}$/)
      .or(z.literal('')),
    address: z.string().trim().max(300).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .refine((value) => {
    // 이름·ID·좌표가 모두 없는 목록은 개별 장소로 가장하지 않는다.
    return Boolean(
      value.query || value.googlePlaceId || value.latitude !== undefined,
    );
  });

// 공유 문장에서 한 개의 지도 링크만 추출하고 길이·주소를 검증한다.
export function sharedMapsUrl(text: string): string {
  // 임의 웹 링크와 여러 링크를 자동 선택하지 않는다.
  return mapsShareUrlSchema.parse(
    singleSharedUrl(
      z
        .string()
        .max(4096)
        .parse(text)
        .match(/https:\/\/[^\s<>"'）)]+/g) || [],
    ),
  );
}

// 여러 링크가 포함된 공유문은 사용자가 하나를 선택하도록 거부한다.
function singleSharedUrl(urls: string[]): string {
  // 자동으로 첫 링크를 가져와 다른 장소를 등록하지 않는다.
  return urls.length === 1 ? urls[0]! : '';
}

// 원본 페이지를 수집하지 않고 주소에 명시된 장소 후보만 읽는다.
export function mapsSharePreview(
  url: URL,
): z.infer<typeof mapsSharePreviewSchema> {
  const named =
    url.searchParams.get('query') ||
    url.searchParams.get('q') ||
    decodePlaceName(url.pathname);
  const label = coordinatePair(named) ? '' : named;
  const [query = '', ...address] = label.split(',').map((part) => part.trim());
  // 임의 데이터 식별자는 Google 장소 ID로 추측하지 않는다.
  return mapsSharePreviewSchema.parse({
    query,
    googlePlaceId: url.searchParams.get('query_place_id') || '',
    ...(address.length ? { address: address.join(', ') } : {}),
    ...mapsCoordinates(url, named),
  });
}

// 공유문에 함께 온 장소 이름·주소를 주소에서 읽은 후보보다 우선한다.
export function sharedMapsPreview(
  text: string,
  url: URL,
): z.infer<typeof mapsSharePreviewSchema> {
  const preview = mapsSharePreview(url);
  const [name, address] = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/https?:\/\//.test(line));
  return mapsSharePreviewSchema.parse({
    ...preview,
    query: name?.slice(0, 200) || preview.query,
    address: address?.slice(0, 300) || preview.address,
  });
}

// 정확한 장소 좌표(!3d!4d)를 지도 화면 중심(@)보다 먼저 사용한다.
function mapsCoordinates(url: URL, named: string) {
  const exact = [
    ...url.href.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g),
  ].at(-1);
  const pair =
    (exact && [exact[1]!, exact[2]!]) ||
    coordinatePair(named) ||
    coordinatePair(url.searchParams.get('ll') || '') ||
    url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)?.slice(1, 3);
  if (!pair) return {};
  const [latitude, longitude] = pair.map(Number);
  return Math.abs(latitude!) <= 90 && Math.abs(longitude!) <= 180
    ? { latitude, longitude }
    : {};
}

// ‘위도,경도’ 형식의 값만 좌표로 읽는다.
function coordinatePair(value: string): string[] | undefined {
  return value
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/)
    ?.slice(1, 3);
}

// 지도 장소·검색 경로의 표시 이름을 사람이 확인할 검색어로 변환한다.
function decodePlaceName(path: string): string {
  // 인코딩이 깨진 경로는 입력 오류로 처리한다.
  return decodeURIComponent(
    path.match(/^\/maps\/(?:place|search)\/([^/@]+)/)?.[1] || '',
  ).replace(/\+/g, ' ');
}
