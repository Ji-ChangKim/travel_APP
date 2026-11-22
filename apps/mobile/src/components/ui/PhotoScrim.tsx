import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@/constants/theme';

// 밝은 사진 위에서도 흰 글자의 대비가 유지되도록 위아래를 어둡게 덮는다.
export default function PhotoScrim({ id }: { id: string }) {
  return (
    <Svg
      width="100%"
      height="100%"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.text} stopOpacity="0.55" />
          <Stop offset="0.3" stopColor={colors.text} stopOpacity="0.2" />
          <Stop offset="0.8" stopColor={colors.text} stopOpacity="0.78" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
