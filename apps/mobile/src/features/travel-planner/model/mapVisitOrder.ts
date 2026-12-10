// 지도에 없는 방문을 건너뛰면 다음 두 장소가 실제로 연속했던 것처럼 보인다.
export function adjacentMapVisits<T extends { ordinal: number }>(
  pins: readonly T[],
) {
  return pins.flatMap((to, index) => {
    const from = pins[index - 1];
    return from && to.ordinal === from.ordinal + 1 ? [{ from, to }] : [];
  });
}
