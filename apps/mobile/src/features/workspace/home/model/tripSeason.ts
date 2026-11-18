// 도시 가이드의 시기 문구를 달 목록으로 읽는다. 예: '10~11월', '12~2월'(해 넘김), '3월 말~4월', '4월'.
// 읽을 수 없는 문구('여행하는 달' 등)는 빈 목록으로 두어 여행 달과 맞춰 보지 않는다.
export function seasonMonths(text: string): number[] {
  const range = text.match(/^(\d{1,2})월?(?:\s*말)?\s*~\s*(\d{1,2})월/);
  if (range) {
    const start = Number(range[1]);
    const end = Number(range[2]);
    if (!validMonth(start) || !validMonth(end)) return [];
    const months: number[] = [];
    for (let month = start; ; month = (month % 12) + 1) {
      months.push(month);
      if (month === end || months.length === 12) return months;
    }
  }
  const single = text.match(/^(\d{1,2})월/);
  return single && validMonth(Number(single[1])) ? [Number(single[1])] : [];
}

// 여행 출발 달에 해당하는 시기만 고른다. 맞는 시기가 없으면 다른 계절 정보를 이번 여행 정보처럼 보여 주지 않는다.
export function seasonForTrip<T extends { months: string }>(
  seasons: readonly T[],
  startDate: string | null | undefined,
): T | undefined {
  const month = startDate ? Number(startDate.slice(5, 7)) : NaN;
  if (!validMonth(month)) return undefined;
  return seasons.find((season) => seasonMonths(season.months).includes(month));
}

function validMonth(month: number): boolean {
  return Number.isInteger(month) && month >= 1 && month <= 12;
}
