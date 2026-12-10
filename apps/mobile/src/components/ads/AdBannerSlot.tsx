import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import type { KpiAdPlacement, KpiPlatform } from '@wherego/validation';
import AppText from '@/components/ui/AppText';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  resolveAdSlotConfig,
  type AdEnvironmentInput,
} from '@/features/ads/model/adPolicy';
import { useLocale } from '@/features/localization/localeState';
import { trackKpiEvent } from '@/services/kpiService';
import copy from './adBannerCopy.json';

type Props = {
  placement: KpiAdPlacement;
  envOverride?: AdEnvironmentInput;
};

function runtimePlatform(): KpiPlatform {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  return 'web';
}

// 광고 실패·미설정·오프라인 시 높이 0으로 즉시 접혀 여행 기능 이용을 방해하지 않는다(AC-11).
export default function AdBannerSlot({ placement, envOverride }: Props) {
  const locale = useLocale();
  const c = copy[locale];
  const { color } = useTransitTheme();
  const [dismissed, setDismissed] = useState(false);
  const loggedRef = useRef<string | null>(null);
  const platform = runtimePlatform();

  const resolved = useMemo(
    () =>
      resolveAdSlotConfig(
        placement,
        platform,
        envOverride ?? {
          mode: process.env.EXPO_PUBLIC_ADS_MODE,
          androidBannerUnitId: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID,
          iosBannerUnitId: process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_ID,
          online: onlineManager.isOnline(),
        },
      ),
    [placement, platform, envOverride],
  );

  useEffect(() => {
    const rawMode = (envOverride?.mode ?? process.env.EXPO_PUBLIC_ADS_MODE)
      ?.trim()
      .toLowerCase();
    if (!resolved.enabled) {
      if (
        (rawMode === 'test' || rawMode === 'production') &&
        (resolved.reason === 'offline' ||
          resolved.reason === 'missing-unit-id' ||
          resolved.reason === 'test-unit-in-production')
      ) {
        const failKey = `ad_fail:${placement}:${resolved.reason}`;
        if (loggedRef.current !== failKey) {
          loggedRef.current = failKey;
          trackKpiEvent('ad_fail', {
            adPlacement: placement,
            adMode: rawMode,
            dedupeKey: failKey,
          });
        }
      }
      return;
    }
    if (dismissed) return;
    const impressionKey = `ad_impression:${placement}:${resolved.mode}`;
    if (loggedRef.current !== impressionKey) {
      loggedRef.current = impressionKey;
      trackKpiEvent('ad_impression', {
        adPlacement: placement,
        adMode: resolved.mode,
        dedupeKey: impressionKey,
      });
    }
  }, [resolved, dismissed, placement, envOverride]);

  if (!resolved.enabled || dismissed) return null;

  return (
    <View
      testID={`ad-banner-slot-${placement}`}
      style={[
        s.container,
        {
          backgroundColor: color.surface,
          borderColor: color.border,
        },
      ]}
    >
      <View style={s.topRow}>
        <View style={[s.badge, { backgroundColor: color.muted }]}>
          <AppText style={[s.badgeText, { color: color.secondary }]}>
            {resolved.isTestAd ? c.testBadge : c.badge}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={c.hideLabel}
          onPress={() => setDismissed(true)}
          style={({ pressed }) => [
            s.closeButton,
            pressed && { backgroundColor: color.muted },
          ]}
        >
          <Ionicons
            accessible={false}
            name="close"
            size={numberToken('primitive.dimension.icon')}
            color={color.secondary}
          />
        </Pressable>
      </View>
      <View style={s.body}>
        <AppText style={[s.title, { color: color.text }]}>
          {c.testTitle}
        </AppText>
        <AppText style={[s.support, { color: color.secondary }]}>
          {c.testSupport}
        </AppText>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[3],
    borderRadius: transitRadius.card,
    borderWidth: numberToken('primitive.border.hairline'),
    gap: transitSpace[2],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: transitSpace[2],
  },
  badge: {
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[1],
    borderRadius: transitRadius.small,
  },
  badgeText: {
    fontSize: transitType.caption.fontSize,
    lineHeight: transitType.caption.lineHeight,
    fontWeight: '700',
  },
  closeButton: {
    minWidth: numberToken('primitive.dimension.touch'),
    minHeight: numberToken('primitive.dimension.touch'),
    borderRadius: transitRadius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: transitSpace[1],
  },
  title: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
  support: {
    fontSize: transitType.caption.fontSize,
    lineHeight: transitType.caption.lineHeight,
  },
});
