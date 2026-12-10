export type DialogAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet' | 'destructive';
  disabled?: boolean;
  loading?: boolean;
};

// 팝업 규격의 행동 순서를 화면마다 다르게 두지 않는다: 주요·위험 행동을 먼저, 취소·보조를 뒤에 둔다.
// 같은 무리 안에서는 호출한 화면이 준 순서를 지킨다.
export function orderedActions(
  actions: readonly DialogAction[],
): DialogAction[] {
  const rank = (action: DialogAction) =>
    action.variant === 'primary' ||
    action.variant === 'destructive' ||
    action.variant === 'danger'
      ? 0
      : 1;
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => rank(a.action) - rank(b.action) || a.index - b.index)
    .map((item) => item.action);
}
