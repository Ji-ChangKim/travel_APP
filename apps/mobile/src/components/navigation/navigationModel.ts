import type { Href, useRouter } from 'expo-router';

// 탐색 목적지와 아이콘은 화면마다 복제하지 않고 같은 계약을 사용한다.
// Figma 플로우의 하단 메뉴 4개: 홈 · 내 여행 · 지도 · 마이.
export const navigationItems = [
  {
    key: 'home',
    copy: 'home',
    label: '홈',
    path: '/(tabs)',
    match: '/',
    icon: 'home-outline',
    activeIcon: 'home',
    isAction: false,
  },
  {
    key: 'plans',
    copy: 'trips',
    label: '내 여행',
    path: '/(tabs)/plans',
    match: '/plans',
    icon: 'briefcase-outline',
    activeIcon: 'briefcase',
    isAction: false,
  },
  {
    key: 'map',
    copy: 'mapTab',
    label: '지도',
    path: '/(tabs)/map',
    match: '/map',
    icon: 'map-outline',
    activeIcon: 'map',
    isAction: false,
  },
  {
    key: 'my',
    copy: 'mine',
    label: '마이',
    path: '/(tabs)/my',
    match: '/my',
    icon: 'person-outline',
    activeIcon: 'person',
    isAction: false,
  },
] as const;

export type NavigationItem = (typeof navigationItems)[number];

// 기존 공개 목록 주소도 발자국 탭 하나에 대응시킨다.
export function isNavigationSelected(path: string, match: string): boolean {
  // 상세에서는 별도 표시 정책이 GNB를 숨기므로 선택 계산만 공유한다.
  return path === match;
}

// 직접 링크에는 고정 복귀를, 앱 안에서 들어온 상세에는 실제 이전 화면을 사용한다.
export function returnToScreen(
  router: Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>,
  fallback: Href,
): void {
  // 외부 주소나 임의 입력을 복귀 경로로 받지 않는다.
  return router.canGoBack() ? router.back() : router.replace(fallback);
}
