import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  kpiEventItemSchema,
  toKpiDayCountBucket,
  type KpiActorMode,
  type KpiAdMode,
  type KpiAdPlacement,
  type KpiEventItem,
  type KpiEventName,
  type KpiPlatform,
} from '@wherego/validation';
import type { DiscoveryDestination } from '@wherego/domain';
import { getLocale } from '@/features/localization/localeState';
import { authBaseUrl } from './cloudAuth';
import { useTripStore } from '@/stores/useTripStore';

export type KpiEventMetadata = {
  cityKey?: DiscoveryDestination['key'];
  dateMode?: 'fixed' | 'undated';
  dayCount?: number;
  adPlacement?: KpiAdPlacement;
  adMode?: KpiAdMode;
  dedupeKey?: string;
};

type KpiTransport = (events: readonly KpiEventItem[]) => Promise<boolean>;

const maxBufferSize = 60;
const maxBatchSize = 20;
let sessionKey = createSessionKey();
let queue: KpiEventItem[] = [];
let seenKeys = new Set<string>();
let flushing = false;
let customTransport: KpiTransport | null = null;

function createSessionKey(): string {
  return Crypto.randomUUID().replace(/-/g, '');
}

function currentPlatform(): KpiPlatform {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  return 'web';
}

function currentActorMode(): KpiActorMode {
  const user = useTripStore.getState().currentUser;
  if (!user) return 'anonymous';
  return user.authProvider === 'guest' ? 'guest' : 'member';
}

// 웹 격리 UI 검수에서는 읽기 전용 요청만 허용되므로 명시 활성 시에만 네트워크 전송한다.
export function isKpiNetworkEnabled(): boolean {
  if (customTransport) return true;
  if (process.env.EXPO_PUBLIC_KPI_ENABLED === 'false') return false;
  if (process.env.EXPO_PUBLIC_KPI_ENABLED === 'true') return true;
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

async function defaultTransport(
  events: readonly KpiEventItem[],
): Promise<boolean> {
  try {
    const response = await fetch(`${authBaseUrl()}/public/kpi/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(Platform.OS !== 'web' ? { Origin: 'travelapp://' } : {}),
      },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// KPI 전송 실패가 여행 일정 작성·저장·이동을 절대 막지 않도록 비차단으로 처리한다.
export async function flushKpiEvents(): Promise<number> {
  if (flushing || !queue.length || !isKpiNetworkEnabled()) return 0;
  flushing = true;
  const batch = queue.slice(0, maxBatchSize);
  try {
    const transport = customTransport ?? defaultTransport;
    const ok = await transport(batch);
    if (!ok) return 0;
    const delivered = new Set(batch.map((item) => item.eventId));
    queue = queue.filter((item) => !delivered.has(item.eventId));
    return batch.length;
  } finally {
    flushing = false;
  }
}

export function trackKpiEvent(
  eventName: KpiEventName,
  metadata: KpiEventMetadata = {},
): KpiEventItem | null {
  const dedupe =
    metadata.dedupeKey ?? (eventName === 'app_open' ? 'session:app_open' : '');
  if (dedupe && seenKeys.has(dedupe)) return null;

  const candidate = kpiEventItemSchema.safeParse({
    eventId: Crypto.randomUUID(),
    eventName,
    sessionKey,
    actorMode: currentActorMode(),
    platform: currentPlatform(),
    locale: getLocale(),
    occurredAt: new Date().toISOString(),
    ...(metadata.cityKey ? { cityKey: metadata.cityKey } : {}),
    ...(metadata.dateMode ? { dateMode: metadata.dateMode } : {}),
    ...(toKpiDayCountBucket(metadata.dayCount)
      ? { dayCountBucket: toKpiDayCountBucket(metadata.dayCount) }
      : {}),
    ...(metadata.adPlacement ? { adPlacement: metadata.adPlacement } : {}),
    ...(metadata.adMode ? { adMode: metadata.adMode } : {}),
  });
  if (!candidate.success) return null;
  if (dedupe) seenKeys.add(dedupe);

  queue = [...queue.slice(-(maxBufferSize - 1)), candidate.data];
  if (isKpiNetworkEnabled()) void flushKpiEvents();
  return candidate.data;
}

export function readQueuedKpiEvents(): readonly KpiEventItem[] {
  return queue;
}

export function configureKpiTransportForTest(
  transport: KpiTransport | null,
): void {
  customTransport = transport;
  sessionKey = createSessionKey();
  queue = [];
  seenKeys = new Set<string>();
  flushing = false;
}
