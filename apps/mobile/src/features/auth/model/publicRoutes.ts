import { discoveryDestinations } from '@wherego/domain';

// 둘러보기에서는 앱에 수록된 공개 도시 가이드만 로그인 없이 연다.
export function isPublicBrowsePath(path: string): boolean {
  // 기본 입력의 공개 여부와 서버 초안·여행 생성의 정식 회원 검사는 별개다.
  return (
    path === '/account' ||
    path === '/planner/help' ||
    path === '/planner/policy' ||
    discoveryDestinations.some(
      (city) => path === '/destinations/' + city.key,
    ) ||
    /^\/community\/[0-9a-f-]{36}$/i.test(path)
  );
}
