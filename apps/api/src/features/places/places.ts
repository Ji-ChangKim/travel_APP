import { z } from 'zod';
import type { Context } from 'hono';
import type { ApiEnvironment } from '../../shared/types';
import { rejectRequest } from '../../shared/errors';
import { readBounded } from '../../shared/http/readBounded';
import { reserveGoogleCall } from './googleUsage';

const querySchema = z.string().trim().min(2).max(200);
const languageSchema = z.enum(['ko', 'ja', 'en']).default('ko');
// 지도 안 검색의 카테고리 칩(카페·맛집·볼거리)만 허용한다. 값이 없으면 전체 검색이다.
const searchTypeSchema = z
  .enum(['cafe', 'restaurant', 'tourist_attraction'])
  .optional();
const responseSchema = z.object({
  places: z
    .array(
      z.object({
        id: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
        displayName: z.object({ text: z.string().min(1).max(300) }),
        formattedAddress: z.string().max(1000).default(''),
        location: z
          .object({
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
          })
          .optional(),
        primaryType: z.string().max(120).optional(),
        types: z.array(z.string().max(120)).max(50).optional(),
        attributions: z
          .array(
            z.object({
              provider: z.string().max(200),
              providerUri: z
                .string()
                .url()
                .max(2000)
                .refine((uri) => {
                  // 출처 링크는 웹 주소만 허용한다.
                  return /^https?:\/\//.test(uri);
                }),
            }),
          )
          .max(20)
          .default([]),
      }),
    )
    .max(10)
    .default([]),
});

// 구글 장소 업종 코드를 일정 표준 분류로 변환한다.
export function resolveGooglePlaceCategory(
  primaryType?: string,
  types?: string[],
): string | undefined {
  if (!primaryType && (!types || types.length === 0)) {
    return undefined;
  }
  const all = [primaryType, ...(types || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (/cafe|coffee|bakery|dessert|tea_house/.test(all)) return '카페';
  if (
    /restaurant|food|meal|ramen|sushi|bar|izakaya|bistro|diner|fast_food/.test(
      all,
    )
  )
    return '식당';
  if (/lodging|hotel|motel|hostel|resort|guest_house|ryokan/.test(all))
    return '숙소';
  if (
    /airport|train_station|subway_station|transit_station|bus_station|ferry_terminal|light_rail_station/.test(
      all,
    )
  )
    return '이동';
  if (
    /shopping_mall|department_store|market|supermarket|store|book_store|clothing_store|convenience_store|gift_shop/.test(
      all,
    )
  )
    return '쇼핑';
  if (
    /tourist_attraction|museum|art_gallery|park|amusement_park|aquarium|zoo|historical_landmark|cultural_landmark|place_of_worship|shrine|temple|church|castle|observation_deck/.test(
      all,
    )
  )
    return '명소';
  return '장소';
}

// 구글 검색·상세 요청에 필요한 비밀 키와 필드 마스크를 구성한다.
function googleHeaders(
  key: string,
  prefix = 'places.',
): Record<string, string> {
  // 서버 키는 URL과 앱 번들에 포함하지 않고 필요한 필드만 요청한다.
  const fields = prefix
    ? [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'primaryType',
        'types',
        'attributions',
      ]
    : ['id', 'displayName', 'formattedAddress', 'location', 'attributions'];
  return {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': key,
    'X-Goog-FieldMask': fields
      .map((field) => {
        // 검색과 상세 응답의 필드 경로를 각각 구성한다.
        return prefix + field;
      })
      .join(','),
  };
}

// 실시간 구글 장소 표시 데이터를 저장 객체와 구분한다.
function displayPlace(place: z.infer<typeof responseSchema>['places'][number]) {
  // 장소 ID 외 공급자 데이터는 서버 DB에 기록하지 않는다.
  const category = resolveGooglePlaceCategory(place.primaryType, place.types);
  return {
    id: place.id,
    title: place.displayName.text,
    address: place.formattedAddress,
    location: place.location || null,
    attributions: place.attributions,
    ...(category ? { category } : {}),
  };
}

// 추천에서도 일반 검색과 같은 고정 공급자·상한·필드 계약을 사용한다.
export async function searchGooglePlaces(
  env: ApiEnvironment['Bindings'],
  query: string,
  fetcher: typeof fetch,
  includedType?:
    'tourist_attraction' | 'restaurant' | 'cafe' | 'park' | 'museum',
) {
  // Google 응답은 메모리에서만 검증하며 임의 URL을 받지 않는다.
  const textQuery = querySchema.parse(query);
  if (!env.GOOGLE_PLACES_API_KEY)
    return rejectRequest('CONFIGURATION_REQUIRED');
  await reserveGoogleCall(env, 'text-search');
  try {
    const response = await fetcher(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: googleHeaders(env.GOOGLE_PLACES_API_KEY),
        body: JSON.stringify({
          textQuery,
          languageCode: 'ko',
          pageSize: 10,
          ...(includedType ? { includedType, strictTypeFiltering: true } : {}),
        }),
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) return rejectRequest('BACKEND_UNAVAILABLE');
    const bytes = await readBounded(response, 65536);
    return responseSchema
      .parse(JSON.parse(new TextDecoder().decode(bytes)))
      .places.map(displayPlace);
  } catch {
    return rejectRequest('BACKEND_UNAVAILABLE');
  }
}

// 고정 공급자에만 인증된 장소 검색 요청을 전송한다.
export async function searchPlaces(
  fetcher: typeof fetch,
  c: Context<ApiEnvironment>,
): Promise<Response> {
  // 서버 비밀 키가 없으면 준비되지 않은 검색을 성공처럼 표시하지 않는다.
  querySchema.parse(c.req.query('q'));
  const includedType = searchTypeSchema.parse(c.req.query('type') || undefined);
  if (c.env.GOOGLE_PLACES_API_KEY)
    await reserveGoogleCall(c.env, 'text-search');
  return c.env.GOOGLE_PLACES_API_KEY
    ? fetcher('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: googleHeaders(c.env.GOOGLE_PLACES_API_KEY),
        body: JSON.stringify({
          textQuery: querySchema.parse(c.req.query('q')),
          languageCode: languageSchema.parse(c.req.query('language')),
          pageSize: 10,
          ...(includedType ? { includedType, strictTypeFiltering: true } : {}),
        }),
        signal: AbortSignal.timeout(10000),
        redirect: 'manual',
      })
        .then((response) => {
          // 공급자 응답은 크기 상한을 적용해 읽는다.
          return readBounded(response, 65536);
        })
        .then((bytes) => {
          // 검색 결과는 메모리에서 검증하고 캐시하거나 자동 저장하지 않는다.
          return c.json({
            data: responseSchema
              .parse(JSON.parse(new TextDecoder().decode(bytes)))
              .places.map(displayPlace),
            meta: { requestId: c.get('requestId') },
          });
        })
        .catch(() => {
          // 공급자 오류 본문과 키는 공개 응답에 포함하지 않는다.
          return rejectRequest('BACKEND_UNAVAILABLE');
        })
    : Promise.resolve(rejectRequest('CONFIGURATION_REQUIRED'));
}

// 저장한 장소 ID의 최신 이름·주소를 요청 시점에 조회한다.
export async function getGooglePlace(
  fetcher: typeof fetch,
  c: Context<ApiEnvironment>,
): Promise<Response> {
  // 임의 URL 대신 검증한 구글 장소 ID만 전달한다.
  const id = z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .parse(c.req.param('placeId'));
  // 키 누락을 명시적 설정 오류로 안내한다.
  if (c.env.GOOGLE_PLACES_API_KEY)
    await reserveGoogleCall(c.env, 'place-details');
  return c.env.GOOGLE_PLACES_API_KEY
    ? fetcher(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=${languageSchema.parse(c.req.query('language'))}`,
        {
          headers: googleHeaders(c.env.GOOGLE_PLACES_API_KEY, ''),
          signal: AbortSignal.timeout(10000),
          redirect: 'manual',
        },
      )
        .then((response) => {
          // 상세 응답도 같은 크기 상한을 적용한다.
          return readBounded(response, 65536);
        })
        .then((bytes) => {
          // 공급자 원문을 DB 또는 공유 캐시에 기록하지 않는다.
          return c.json({
            data: displayPlace(
              responseSchema.shape.places
                .removeDefault()
                .element.parse(JSON.parse(new TextDecoder().decode(bytes))),
            ),
            meta: { requestId: c.get('requestId') },
          });
        })
        .catch(() => {
          // 공급자 오류와 서버 키를 사용자에게 노출하지 않는다.
          return rejectRequest('BACKEND_UNAVAILABLE');
        })
    : Promise.resolve(rejectRequest('CONFIGURATION_REQUIRED'));
}
