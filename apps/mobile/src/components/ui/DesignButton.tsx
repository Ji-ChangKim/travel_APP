import Text from './AppText';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitType,
  transitRadius,
  useTransitTheme,
} from '@/constants/transitTheme';

interface Props {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'destructive' | 'quiet';
  selected?: boolean;
  selectionStyle?: 'check' | 'fill';
  checked?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  loading?: boolean;
  size?: 'default' | 'chip' | 'icon' | 'day' | 'header' | 'compact';
  icon?: (color: string) => ReactNode;
}

export default function DesignButton({
  variant = 'secondary',
  ...props
}: Props) {
  const { color } = useTransitTheme();
  const [focused, setFocused] = useState(false);
  const disabled = Boolean(props.disabled || props.loading);
  const selected = props.checked ?? props.selected;
  const filled =
    selected && props.checked === undefined && props.selectionStyle !== 'check';
  const primary = variant === 'primary';
  const foreground = props.disabled
    ? color.onDisabled
    : filled
      ? color.onSelected
      : primary
        ? color.onPrimary
        : variant === 'destructive'
          ? color.onDanger
          : variant === 'danger'
            ? color.danger
            : color.text;
  const background = props.disabled
    ? color.disabled
    : filled
      ? color.selected
      : primary
        ? color.primary
        : variant === 'destructive'
          ? color.danger
          : variant === 'quiet'
            ? color.muted
            : color.surface;
  const compact = props.size === 'compact';
  const buttonColors = {
    backgroundColor: background,
    borderColor:
      focused || filled
        ? color.focus
        : variant === 'quiet' || primary
          ? background
          : color.control,
  };
  const small =
    props.size === 'chip' || props.size === 'day' || props.size === 'compact';
  return (
    <Pressable
      accessibilityRole={props.checked === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={props.accessibilityLabel || props.label}
      accessibilityState={{
        disabled,
        selected: props.selected,
        checked: props.checked,
        expanded: props.expanded,
        busy: props.loading,
      }}
      aria-selected={props.selected}
      aria-checked={props.checked}
      aria-expanded={props.expanded}
      disabled={disabled}
      onPress={props.onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        s.touch,
        props.size === 'chip' && s.chipTouch,
        props.size !== 'chip' &&
          !compact && {
            ...buttonColors,
            backgroundColor: pressed && primary ? color.pressed : background,
          },
        props.size === 'icon' && s.icon,
        compact && s.compactTouch,
        pressed && primary && compact && { opacity: 0.86 },
        props.size !== 'chip' &&
          focused && [s.focused, { outlineColor: color.focus }],
        pressed && !primary && { opacity: 0.8 },
      ]}
    >
      <View
        style={[
          s.contents,
          props.size === 'chip' && [
            s.chip,
            {
              backgroundColor: background,
              borderColor: focused || filled ? color.focus : color.control,
            },
          ],
          small && s.small,
          compact && [s.compactFace, buttonColors],
        ]}
      >
        {props.loading ? (
          <ActivityIndicator color={foreground} />
        ) : props.icon ? (
          <View accessible={false}>{props.icon(foreground)}</View>
        ) : props.checked !== undefined || props.selectionStyle === 'check' ? (
          <Ionicons
            accessible={false}
            name={selected ? 'checkbox-outline' : 'square-outline'}
            size={24}
            color={foreground}
          />
        ) : null}
        {props.label ? (
          <Text
            variant={small ? 'navigation' : 'body'}
            style={[s.label, small && s.smallLabel, { color: foreground }]}
          >
            {props.label}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  touch: {
    minHeight: numberToken('component.button.minTarget'),
    minWidth: numberToken('component.button.minTarget'),
    borderRadius: transitRadius.control,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  chipTouch: { borderWidth: 0, paddingHorizontal: 0, paddingVertical: 8 },
  icon: { paddingHorizontal: 8, paddingVertical: 8, alignSelf: 'flex-start' },
  compactTouch: { borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
  compactFace: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: transitRadius.control,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  contents: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  chip: {
    minHeight: numberToken('component.chip.visualMinHeight'),
    borderRadius: transitRadius.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  small: { gap: 8 },
  label: {
    fontSize: transitType.label.fontSize,
    lineHeight: transitType.label.lineHeight,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  smallLabel: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
  },
  focused: { outlineWidth: 2, outlineOffset: 2 },
});
