import type {
  KpiAdMode,
  KpiAdPlacement,
  KpiPlatform,
} from '@wherego/validation';

// Google AdMob 공식 시험 배너 단위 ID (출시 심사 전 실광고 자가 클릭 위반 방지용)
export const ADMOB_TEST_BANNER_IDS = {
  android: 'ca-app-pub-3940256099942544/6300978111',
  ios: 'ca-app-pub-3940256099942544/2934735716',
} as const;

export type BlockedAdScreen =
  | 'auth'
  | 'onboarding'
  | 'trip-create'
  | 'itinerary-edit'
  | 'record-edit'
  | 'account-delete';

export type AdPlacementCandidate = KpiAdPlacement | BlockedAdScreen;

export type AdEnvironmentInput = {
  mode?: string;
  androidBannerUnitId?: string;
  iosBannerUnitId?: string;
  online?: boolean;
};

export type ResolvedAdSlotConfig =
  | {
      enabled: true;
      mode: KpiAdMode;
      placement: KpiAdPlacement;
      unitId: string;
      isTestAd: boolean;
    }
  | {
      enabled: false;
      reason:
        | 'disabled'
        | 'blocked-screen'
        | 'offline'
        | 'unsupported-platform'
        | 'missing-unit-id'
        | 'test-unit-in-production';
    };

const allowedPlacements = new Set<string>([
  'home-feed',
  'trip-list',
  'destination-guide',
]);
const unitIdPattern = /^ca-app-pub-\d{16}\/\d{10}$/;
const publisherIdPattern = /^pub-\d{16}$/;

export function isValidAdMobUnitId(value: string | undefined): value is string {
  return Boolean(value && unitIdPattern.test(value.trim()));
}

export function isValidAdMobPublisherId(
  value: string | undefined,
): value is string {
  return Boolean(value && publisherIdPattern.test(value.trim()));
}

export function isOfficialTestUnitId(unitId: string): boolean {
  return (
    unitId === ADMOB_TEST_BANNER_IDS.android ||
    unitId === ADMOB_TEST_BANNER_IDS.ios
  );
}

// 저장·입력·인증·편집·계정삭제 화면을 침범하지 않는 배너 노출 정책을 판정한다.
export function resolveAdSlotConfig(
  placement: AdPlacementCandidate,
  platform: KpiPlatform,
  env: AdEnvironmentInput = {
    mode: process.env.EXPO_PUBLIC_ADS_MODE,
    androidBannerUnitId: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID,
    iosBannerUnitId: process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_ID,
    online: true,
  },
): ResolvedAdSlotConfig {
  if (!allowedPlacements.has(placement))
    return { enabled: false, reason: 'blocked-screen' };
  const safePlacement = placement as KpiAdPlacement;

  const rawMode = env.mode?.trim().toLowerCase();
  if (rawMode !== 'test' && rawMode !== 'production')
    return { enabled: false, reason: 'disabled' };
  if (env.online === false) return { enabled: false, reason: 'offline' };

  if (rawMode === 'test') {
    const unitId =
      platform === 'ios'
        ? ADMOB_TEST_BANNER_IDS.ios
        : ADMOB_TEST_BANNER_IDS.android;
    return {
      enabled: true,
      mode: 'test',
      placement: safePlacement,
      unitId,
      isTestAd: true,
    };
  }

  if (platform === 'web')
    return { enabled: false, reason: 'unsupported-platform' };

  const configuredUnit =
    platform === 'ios'
      ? env.iosBannerUnitId?.trim()
      : env.androidBannerUnitId?.trim();
  if (!isValidAdMobUnitId(configuredUnit))
    return { enabled: false, reason: 'missing-unit-id' };
  if (isOfficialTestUnitId(configuredUnit))
    return { enabled: false, reason: 'test-unit-in-production' };

  return {
    enabled: true,
    mode: 'production',
    placement: safePlacement,
    unitId: configuredUnit,
    isTestAd: false,
  };
}
