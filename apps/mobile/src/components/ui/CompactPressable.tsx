import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { designTokens } from '@/constants/theme';

// 칩은 작게 보이되, 손가락으로 누르는 영역은 48dp를 유지한다.
export default function CompactPressable({
  style,
  children,
  ...props
}: PressableProps) {
  return (
    <Pressable {...props} style={s.touch}>
      {(state) => (
        <View
          style={[s.visual, typeof style === 'function' ? style(state) : style]}
        >
          {typeof children === 'function' ? children(state) : children}
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  touch: {
    minHeight: designTokens.control.small.touchHeight,
    justifyContent: 'center',
  },
  visual: { minHeight: designTokens.control.small.visualHeight },
});
