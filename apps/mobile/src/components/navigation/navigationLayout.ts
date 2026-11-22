import { create } from 'zustand';

// 글자가 커져 GNB가 높아져도 마지막 콘텐츠와 고정 버튼을 가리지 않게 실제 높이를 공유한다.
export const useNavigationLayout = create<{ height: number }>(() => ({
  height: 0,
}));

export function recordNavigationHeight(height: number): void {
  if (useNavigationLayout.getState().height !== height)
    useNavigationLayout.setState({ height });
}
