import { z } from 'zod';
import { discoveryKeySchema } from './discovery';
import { calendarDateSchema, foundationUuidSchema } from './foundation';

export const kpiEventNameSchema = z.enum([
  'app_open',
  'destination_view',
  'auth_google_complete',
  'auth_guest_start',
  'trip_create',
  'plan_first_save',
  'plan_save',
  'transit_review_save',
  'today_directions_open',
  'guest_import_complete',
  'ad_impression',
  'ad_click',
  'ad_fail',
]);

export const kpiActorModeSchema = z.enum(['member', 'guest', 'anonymous']);
export const kpiPlatformSchema = z.enum(['android', 'ios', 'web']);
export const kpiLocaleSchema = z.enum(['ko', 'ja', 'en']);
export const kpiAdPlacementSchema = z.enum([
  'home-feed',
  'trip-list',
  'destination-guide',
]);
export const kpiAdModeSchema = z.enum(['test', 'production']);
export const kpiDayCountBucketSchema = z.enum(['1-2', '3-5', '6-10', '11-30']);

// 이메일·토큰·숙소 주소·좌표 원문이 유입되지 않도록 정형 열거값만 허용한다.
export const kpiEventItemSchema = z
  .object({
    eventId: foundationUuidSchema,
    eventName: kpiEventNameSchema,
    sessionKey: z
      .string()
      .regex(/^[A-Za-z0-9_-]{8,64}$/)
      .refine((value) => !value.includes('@')),
    actorMode: kpiActorModeSchema,
    platform: kpiPlatformSchema,
    locale: kpiLocaleSchema,
    occurredAt: z.string().datetime(),
    cityKey: discoveryKeySchema.optional(),
    dateMode: z.enum(['fixed', 'undated']).optional(),
    dayCountBucket: kpiDayCountBucketSchema.optional(),
    adPlacement: kpiAdPlacementSchema.optional(),
    adMode: kpiAdModeSchema.optional(),
  })
  .strict();

export const kpiEventBatchSchema = z
  .object({
    events: z.array(kpiEventItemSchema).min(1).max(20),
  })
  .strict();

export const kpiSummaryQuerySchema = z
  .object({
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: '조회 종료일은 시작일 이후여야 합니다.',
    path: ['to'],
  });

export function toKpiDayCountBucket(
  dayCount: number | undefined,
): z.infer<typeof kpiDayCountBucketSchema> | undefined {
  if (!Number.isInteger(dayCount) || !dayCount || dayCount < 1 || dayCount > 30)
    return undefined;
  if (dayCount <= 2) return '1-2';
  if (dayCount <= 5) return '3-5';
  if (dayCount <= 10) return '6-10';
  return '11-30';
}

export type KpiEventName = z.infer<typeof kpiEventNameSchema>;
export type KpiActorMode = z.infer<typeof kpiActorModeSchema>;
export type KpiPlatform = z.infer<typeof kpiPlatformSchema>;
export type KpiLocale = z.infer<typeof kpiLocaleSchema>;
export type KpiAdPlacement = z.infer<typeof kpiAdPlacementSchema>;
export type KpiAdMode = z.infer<typeof kpiAdModeSchema>;
export type KpiDayCountBucket = z.infer<typeof kpiDayCountBucketSchema>;
export type KpiEventItem = z.infer<typeof kpiEventItemSchema>;
export type KpiEventBatch = z.infer<typeof kpiEventBatchSchema>;
