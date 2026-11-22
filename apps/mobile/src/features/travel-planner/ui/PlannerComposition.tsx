import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitRadius,
  useTransitTheme,
} from '@/constants/transitTheme';
import { PlannerText } from './PlannerUi';

export function PlannerChoiceRow({
  label,
  value,
  description,
  icon,
  onPress,
  disabled = false,
}: {
  label: string;
  value: string;
  description?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { color } = useTransitTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <PlannerText role="labelSmall">{label}</PlannerText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          s.choice,
          {
            backgroundColor: pressed ? color.selected : color.muted,
            borderColor: focused ? color.focus : color.muted,
          },
        ]}
      >
        <Ionicons
          accessible={false}
          name={icon}
          size={24}
          color={color.primary}
        />
        <View style={s.value}>
          <PlannerText>{value}</PlannerText>
          {description ? (
            <PlannerText role="support" muted>
              {description}
            </PlannerText>
          ) : null}
        </View>
        <Ionicons
          accessible={false}
          name="chevron-forward-outline"
          size={20}
          color={color.secondary}
        />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  field: { gap: 12 },
  value: { flex: 1, minWidth: 0, gap: 4 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: numberToken('component.input.minHeight'),
    minWidth: numberToken('component.button.minTarget'),
    borderRadius: transitRadius.control,
    borderWidth: 1,
    padding: 16,
  },
});
