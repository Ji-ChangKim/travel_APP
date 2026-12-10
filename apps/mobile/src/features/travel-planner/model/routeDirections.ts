import type { WorkspaceSchedule } from '@wherego/domain';

// 위치가 있는 방문지가 둘 이상일 때만 Google 지도 길찾기 주소를 만든다.
// 이동 거리·시간은 앱이 계산하지 않고 Google 지도에서 확인하게 한다.
export function routeDirectionsUrl(
  visits: WorkspaceSchedule[],
  travelmode: 'walking' | 'driving' | 'transit' | null = 'walking',
): string | null {
  const points = visits
    .filter((visit) => visit.location)
    .map((visit) => `${visit.location!.latitude},${visit.location!.longitude}`);
  if (points.length < 2) return null;
  const params = new URLSearchParams({
    api: '1',
    origin: points[0]!,
    destination: points[points.length - 1]!,
  });
  if (travelmode) params.set('travelmode', travelmode);
  if (points.length > 2) params.set('waypoints', points.slice(1, -1).join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
