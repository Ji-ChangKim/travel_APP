import { Platform } from 'react-native';
import type { z } from 'zod';
import {
  isShortMapsUrl,
  mapsSharePreviewSchema,
  resolveShortMapsUrl,
  sharedMapsPreview,
  sharedMapsUrl,
} from '@wherego/validation';
import { requestFoundation, requestSignal } from '@wherego/api-client';
import { serverOptions } from '../../shared/manager/service';

export type MapsPlace = z.infer<typeof mapsSharePreviewSchema>;

// 공유 링크에서 일정 후보를 만든다. 유료 장소 검색을 쓰지 않아 게스트도 사용할 수 있다.
export async function importMapsLink(
  text: string,
  userId: string,
): Promise<MapsPlace> {
  const url = new URL(sharedMapsUrl(text));
  if (!isShortMapsUrl(url)) return sharedMapsPreview(text, url);
  if (Platform.OS !== 'web') {
    const landed = await resolveShortMapsUrl(
      url,
      fetch,
      requestSignal(undefined, 10000),
    );
    return sharedMapsPreview(text, landed);
  }
  // 웹 브라우저는 다른 도메인의 이동 주소를 읽을 수 없어 서버가 대신 확인한다.
  const options = await serverOptions(userId);
  const response = await requestFoundation(
    options,
    `/places/import?text=${encodeURIComponent(text)}`,
  );
  return mapsSharePreviewSchema.parse(response.data);
}
