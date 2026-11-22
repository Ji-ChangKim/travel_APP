import { z } from 'zod';
import { foundationUuidSchema, tripDestinationsSchema } from './foundation';
import { limitedText } from './text';

const optionalMinutes = z.number().int().min(0).max(1440).nullable();
const reviewTime = z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/);
export const transitReviewSchema = z
  .object({
    status: z.enum(['unchecked', 'sourceChecked', 'needsRecheck']),
    sourceUrl: z.union([
      z.literal(''),
      z
        .string()
        .max(2048)
        .url()
        .refine((value) => value.startsWith('https://')),
    ]),
    sourceLabel: z.string().trim().pipe(limitedText(100)),
    travelMinutes: optionalMinutes,
    walkingMinutes: optionalMinutes,
    waitingMinutes: optionalMinutes,
    transferMinutes: optionalMinutes,
    departureTime: reviewTime,
    arrivalTime: reviewTime,
    arrivalDayOffset: z.number().int().min(0).max(2).nullable(),
    checkedAt: z.string().datetime().nullable(),
    forDate: z.union([z.string().date(), z.literal('')]),
    basis: z.string().max(4000),
    memo: limitedText(500),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.status !== 'sourceChecked') return;
    if (!value.sourceLabel || !value.checkedAt || !value.forDate)
      context.addIssue({ code: 'custom', message: 'REVIEW_SOURCE_REQUIRED' });
    if (!value.departureTime && !value.arrivalTime) return;
    if (
      !value.departureTime ||
      !value.arrivalTime ||
      value.arrivalDayOffset === null
    ) {
      context.addIssue({
        code: 'custom',
        message: 'REVIEW_TIME_PAIR_REQUIRED',
      });
      return;
    }
    const clockMinutes = (text: string) =>
      Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
    if (
      clockMinutes(value.arrivalTime) + value.arrivalDayOffset * 1440 <
      clockMinutes(value.departureTime)
    )
      context.addIssue({
        code: 'custom',
        message: 'REVIEW_ARRIVAL_BEFORE_DEPARTURE',
      });
  });

export const travelModeSchema = z.enum(['WALK', 'DRIVE', 'TRANSIT']);
export const publicTravelLegSchema = z
  .object({
    fromScheduleId: foundationUuidSchema,
    toScheduleId: foundationUuidSchema,
    mode: travelModeSchema,
  })
  .strict();
export const travelLegSchema = z
  .object({
    review: transitReviewSchema.optional(),
    dayId: foundationUuidSchema,
    fromScheduleId: foundationUuidSchema,
    toScheduleId: foundationUuidSchema,
    mode: travelModeSchema,
  })
  .strict()
  .refine((input) => input.fromScheduleId !== input.toScheduleId);

export const destinationsInputSchema = z
  .object({
    destinations: tripDestinationsSchema,
    assignments: z
      .array(
        z
          .object({
            dayId: foundationUuidSchema,
            destinationId: foundationUuidSchema,
          })
          .strict(),
      )
      .max(90),
  })
  .strict();

export const recommendationInputSchema = z
  .object({
    dayId: foundationUuidSchema,
    interest: z.enum(['sights', 'food', 'cafe', 'nature', 'culture']),
    pace: z.enum(['relaxed', 'balanced', 'active']),
  })
  .strict();

export const recommendationResultSchema = z.object({
  tripVersion: z.number().int().positive(),
  dayId: foundationUuidSchema,
  destinationId: foundationUuidSchema,
  generatedAt: z.string().datetime(),
  items: z
    .array(
      z.object({
        placeId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
        title: z.string().max(300),
        address: z.string().max(1000),
        reason: z.string().max(500),
        attributions: z
          .array(
            z.object({ provider: z.string(), providerUri: z.string().url() }),
          )
          .max(20),
      }),
    )
    .max(5),
});

export const routeEstimateSchema = z.object({
  tripVersion: z.number().int().positive().optional(),
  fromScheduleId: foundationUuidSchema,
  toScheduleId: foundationUuidSchema,
  mode: travelModeSchema,
  durationSeconds: z.number().finite().nonnegative(),
  distanceMeters: z.number().finite().nonnegative(),
  queriedAt: z.string().datetime(),
});
