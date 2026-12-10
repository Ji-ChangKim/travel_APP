import { StyleSheet, View } from 'react-native';
import {
  transitRadius,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';

// 로그인 뒤 온보딩(약관 동의 → 프로필 만들기)의 진행 막대. 단계 수만 보여 주고 문구는 두지 않는다.
export default function OnboardingProgress({
  step,
  total,
}: {
  step: number;
  total: number;
}) {
  const { color } = useTransitTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: step }}
      style={[s.track, { backgroundColor: color.raised }]}
    >
      <View
        style={[
          s.fill,
          { width: `${(step / total) * 100}%`, backgroundColor: color.primary },
        ]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    height: transitSpace[1],
    borderRadius: transitRadius.pill,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: transitRadius.pill },
});
