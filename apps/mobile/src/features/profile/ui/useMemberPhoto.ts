import { useEffect, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';
import {
  memberPhotoSource,
  releaseMemberPhotoSource,
} from '@/features/profile/manager/memberProfilePhotoService';

// 회원 사진은 인증된 요청으로 받아 화면 메모리에서만 보여 준다. 게스트·사진 없음은 undefined.
export function useMemberPhoto(
  userId: string | undefined,
  url: string | undefined,
): ImageSourcePropType | undefined {
  // 불러온 사진은 계정·주소 키와 함께 보관해 다른 사진이 잠시 섞여 보이지 않게 한다.
  const key = userId && url ? `${userId}:${url}` : '';
  const [loaded, setLoaded] = useState<{
    key: string;
    source: ImageSourcePropType;
  }>();
  useEffect(() => {
    if (!userId || !url) return;
    let active = true;
    let source: ImageSourcePropType | undefined;
    memberPhotoSource(userId, url)
      .then((value) => {
        source = value;
        if (active) setLoaded({ key: `${userId}:${url}`, source: value });
        else releaseMemberPhotoSource(value);
      })
      .catch(() => {
        // 사진을 못 불러와도 기본 이미지로 화면을 계속 보여 준다.
      });
    return () => {
      active = false;
      if (source) releaseMemberPhotoSource(source);
    };
  }, [userId, url]);
  return key && loaded?.key === key ? loaded.source : undefined;
}
