import { z } from 'zod';
import {
  calendarDateSchema,
  foundationUuidSchema,
  isAllowedTripPeriod,
  isSupportedTimezone,
  tripDestinationsSchema,
} from './foundation';
import { flightDetailsSchema } from './flight';
import { travelLegSchema } from './planning';
import { limitedText } from './text';

const time = z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/);
const minutes = z.number().int().min(0).max(1440).nullable();
export const dayConditionsSchema = z
  .object({
    departure: z.string().trim().max(300),
    departureTime: time,
    returnPlace: z.string().trim().max(300),
    returnTime: time,
    oneWay: z.boolean(),
    walkSegmentLimitMinutes: minutes,
    walkDayLimitMinutes: minutes,
    memo: limitedText(500),
  })
  .strict();

export const plannerTripSchema = z
  .object({
    title: z.string().trim().pipe(limitedText(40, 1)),
    country: z.string().trim().min(1).max(50),
    city: z.string().trim().min(1).max(50),
    timezone: z.string().refine(isSupportedTimezone),
    destinations: tripDestinationsSchema.optional(),
    dateMode: z.enum(['fixed', 'undated']),
    dayCount: z.number().int().min(1).max(30),
    startDate: z.union([calendarDateSchema, z.literal('')]),
    endDate: z.union([calendarDateSchema, z.literal('')]),
  })
  .strict()
  .refine((input) =>
    input.dateMode === 'undated'
      ? input.startDate === '' && input.endDate === ''
      : isAllowedTripPeriod(input, 30) &&
        Math.round(
          (Date.parse(input.endDate) - Date.parse(input.startDate)) / 86400000,
        ) +
          1 ===
          input.dayCount,
  );

const location = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();
export const plannerDaySchema = z
  .object({
    id: foundationUuidSchema,
    dayNumber: z.number().int().min(1).max(30),
    tripDate: z.union([calendarDateSchema, z.literal('')]),
    conditions: dayConditionsSchema.optional(),
    destinationId: foundationUuidSchema.optional(),
    planTitle: z.string().max(200).optional(),
    planConcept: z.string().max(2000).optional(),
  })
  .strict();

// 저장 대상은 일정 필드만 받는다. 비용·영수증·멤버·공개 상태는 이 명령으로 바꾸지 않는다.
export const plannerSaveSchema = z
  .object({
    travelLegs: z.array(travelLegSchema).max(600).optional(),
    trip: plannerTripSchema,
    days: z.array(plannerDaySchema).min(1).max(30),
    itinerary: z
      .array(
        z
          .object({
            id: foundationUuidSchema,
            dayId: foundationUuidSchema,
            title: z.string().trim().pipe(limitedText(100, 1)),
            type: z.enum([
              'PLACE',
              'TRANSPORT',
              'STAY',
              'RESERVATION',
              'TODO',
              'MEMO',
            ]),
            timeSlot: time.nullable(),
            sortOrder: z.number().int().min(1).max(10000),
            memo: limitedText(500).nullable(),
            address: limitedText(300),
            location: location.nullable().optional(),
            durationMinutes: minutes.optional(),
            category: z.string().max(40).nullable().optional(),
            googlePlaceId: z
              .string()
              .regex(/^[A-Za-z0-9_-]{1,200}$/)
              .optional(),
            flight: flightDetailsSchema.nullable().optional(),
            planContent: z
              .object({
                description: z.string().max(4000),
                choiceGroup: z.string().min(1).max(80).optional(),
                choiceLabel: z.string().max(200).optional(),
                choiceKind: z.enum(['choice', 'backup']).optional(),
              })
              .strict()
              .nullable()
              .optional(),
          })
          .strict(),
      )
      .max(600),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (!plannerTripSchema.safeParse(input.trip).success) return;
    const destinations = input.trip.destinations;
    if (destinations) {
      const primary = destinations[0]!;
      const cityIds = new Set(destinations.map((city) => city.id));
      if (
        primary.country !== input.trip.country ||
        primary.city !== input.trip.city ||
        primary.timezone !== input.trip.timezone ||
        input.days.some(
          (day) => !day.destinationId || !cityIds.has(day.destinationId),
        )
      )
        ctx.addIssue({ code: 'custom', message: 'INVALID_DAY_DESTINATION' });
    }
    const ids = new Set(input.days.map((day) => day.id));
    if (
      ids.size !== input.days.length ||
      input.days.length !== input.trip.dayCount
    )
      ctx.addIssue({ code: 'custom', message: 'DAY_COUNT_MISMATCH' });
    const visits = new Set<string>();
    for (const [index, day] of input.days.entries()) {
      const expected =
        input.trip.dateMode === 'undated'
          ? ''
          : new Date(Date.parse(input.trip.startDate) + index * 86400000)
              .toISOString()
              .slice(0, 10);
      if (
        day.dayNumber !== index + 1 ||
        day.tripDate !== expected ||
        input.itinerary.filter((item) => item.dayId === day.id).length > 20
      )
        ctx.addIssue({ code: 'custom', message: 'INVALID_DAY' });
    }
    for (const visit of input.itinerary) {
      if (!ids.has(visit.dayId) || visits.has(visit.id))
        ctx.addIssue({ code: 'custom', message: 'INVALID_VISIT' });
      visits.add(visit.id);
    }
  });
export type PlannerSaveInput = z.infer<typeof plannerSaveSchema>;
