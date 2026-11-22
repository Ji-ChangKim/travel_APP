import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '@/components/ui/AppText';
import {
  numberToken,
  transitRadius,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { useTopModal } from '@/features/accessibility/modalLayers';
import { requestScheduleExit } from '@/features/workspace/schedule/ui/scheduleExitGuard';
import { hasGlobalNavigation } from './navigationPolicy';
import { navigationItems, isNavigationSelected } from './navigationModel';
import { recordNavigationHeight } from './navigationLayout';

export default function GlobalNavigation() {
  useLocale();
  const path = usePathname();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const modal = useTopModal();
  const { color } = useTransitTheme();
  const pending = useRef(false);
  const blocked = Boolean(modal && (modal.strict || modal.native));
  useEffect(() => {
    pending.current = false;
  }, [path]);
  if (
    !segments.length ||
    !hasGlobalNavigation(path) ||
    (modal && !modal.strict)
  )
    return null;
  return (
    <View
      testID="global-navigation"
      onLayout={(event) =>
        recordNavigationHeight(event.nativeEvent.layout.height)
      }
      accessibilityLabel={tp('navigation')}
      accessibilityElementsHidden={blocked}
      importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
      aria-hidden={blocked}
      pointerEvents={blocked ? 'none' : 'auto'}
      style={[
        s.bar,
        {
          backgroundColor: color.surface,
          borderColor: color.border,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {navigationItems.map((item) => {
        const selected = isNavigationSelected(path, item.match);
        const label = tp(
          item.key === 'home'
            ? 'trips'
            : item.key === 'places'
              ? 'places'
              : 'account',
        );
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => {
              if (pending.current || selected) return;
              requestScheduleExit(() => {
                pending.current = true;
                router.navigate(item.path);
              });
            }}
            style={({ pressed }) => [
              s.item,
              {
                backgroundColor: selected
                  ? color.selected
                  : pressed
                    ? color.muted
                    : color.surface,
              },
            ]}
          >
            <View testID="navigation-icon-slot">
              <Ionicons
                accessible={false}
                name={item.icon}
                size={numberToken('component.gnb.iconSize')}
                color={selected ? color.onSelected : color.text}
              />
            </View>
            <Text
              variant="navigation"
              style={[
                s.label,
                { color: selected ? color.onSelected : color.text },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 4,
    paddingHorizontal: 8,
    paddingTop: 8,
    zIndex: 100,
    elevation: 4,
  },
  item: {
    flex: 1,
    minWidth: 48,
    minHeight: numberToken('component.gnb.minHeight'),
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: transitRadius.control,
  },
  label: {
    width: '100%',
    flexShrink: 1,
    textAlign: 'center',
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
});
