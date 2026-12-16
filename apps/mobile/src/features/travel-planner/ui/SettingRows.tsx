import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from '@/components/ui/AppText';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { PlannerText } from './PlannerUi';

// 마이·설정의 항목 묶음. 제목 아래 행들을 한 장의 표면에 구분선으로 나눠 담는다.
export function SettingGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { color } = useTransitTheme();
  return (
    <View style={s.group}>
      <PlannerText role="labelSmall" muted>
        {title}
      </PlannerText>
      <View
        style={[
          s.surface,
          { backgroundColor: color.surface, borderColor: color.border },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

// 아이콘 · 이름 · 현재 값 · 화살표 한 줄. onPress가 없으면 정보만 보여 주는 행이다.
export function SettingRow({
  icon,
  label,
  value,
  danger = false,
  last = false,
  testID,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  danger?: boolean;
  last?: boolean;
  testID?: string;
  onPress?: () => void;
}) {
  const { color } = useTransitTheme();
  const border = last
    ? null
    : {
        borderBottomWidth: numberToken('primitive.border.hairline'),
        borderBottomColor: color.border,
      };
  const body = (
    <>
      <Ionicons
        accessible={false}
        name={icon}
        size={numberToken('primitive.dimension.icon')}
        color={danger ? color.danger : color.secondary}
      />
      <AppText style={[s.label, { color: danger ? color.danger : color.text }]}>
        {label}
      </AppText>
      {value ? (
        <AppText style={[s.value, { color: color.secondary }]}>{value}</AppText>
      ) : null}
      {onPress ? (
        <Ionicons
          accessible={false}
          name="chevron-forward"
          size={numberToken('primitive.dimension.icon')}
          color={color.secondary}
        />
      ) : null}
    </>
  );
  const name = value ? `${label} ${value}` : label;
  if (!onPress)
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={name}
        style={[s.row, border]}
      >
        {body}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        border,
        pressed && { backgroundColor: color.muted },
      ]}
    >
      {body}
    </Pressable>
  );
}

const s = StyleSheet.create({
  group: { gap: transitSpace[2] },
  surface: {
    borderWidth: numberToken('primitive.border.hairline'),
    borderRadius: transitRadius.card,
    overflow: 'hidden',
  },
  row: {
    minHeight: numberToken('primitive.dimension.touch'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[2],
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[2],
  },
  label: {
    flex: 1,
    minWidth: 0,
    fontSize: transitType.body.fontSize,
    lineHeight: transitType.body.lineHeight,
  },
  value: {
    flexShrink: 1,
    maxWidth: '45%',
    textAlign: 'right',
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
});
