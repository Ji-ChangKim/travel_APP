import { z } from 'zod';
import { isDecimalCurrency } from '@wherego/domain';
import { flightDetailsSchema } from './flight';
import { dayConditionsSchema, plannerSaveSchema } from './planner';
import {
  destinationsInputSchema,
  travelLegSchema,
  publicTravelLegSchema,
} from './planning';
import {
  tripDestinationsSchema,
  calendarDateSchema,
  decimalExpenseSchema,
  foundationUuidSchema,
  isAllowedTripPeriod,
  supportedCurrencySchema,
  tripTitleInputSchema,
} from './foundation';

// 일정·사진·지출 입력에서 UUID 부모를 재사용한다.
const idInput = z.object({ id: foundationUuidSchema }).strict();
const optionalId = foundationUuidSchema.optional();
const title = z.string().trim().min(1).max(100);
const roles = z.enum(['editor', 'viewer']);
// 공개용 계획 원문은 개인 메모와 별도 저장하며 원문 공백을 보존한다.
export const schedulePlanContentSchema = z
  .object({
    description: z.string().max(4000),
    choiceGroup: z.string().min(1).max(80).optional(),
    choiceLabel: z.string().max(200).optional(),
    choiceKind: z.enum(['choice', 'backup']).optional(),
  })
  .strict()
  .refine((input) => {
    // 선택·대체 표시는 같은 그룹을 지정했을 때만 허용한다.
    return (
      !(input.choiceLabel || input.choiceKind) || Boolean(input.choiceGroup)
    );
  }, '선택할 장소 그룹을 지정해 주세요.');
// 지도 위치는 위도·경도 쌍과 유효 범위를 함께 검사한다.
export const scheduleLocationSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict();
export const scheduleInputSchema = z
  .object({
    id: foundationUuidSchema,
    dayId: foundationUuidSchema,
    title,
    type: z.enum(['PLACE', 'TRANSPORT', 'STAY', 'RESERVATION', 'TODO', 'MEMO']),
    timeSlot: z
      .string()
      .regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/)
      .default(''),
    sortOrder: z.number().int().positive().max(10000),
    memo: z.string().max(300).default(''),
    address: z.string().max(200).default(''),
    location: scheduleLocationSchema.nullable().optional(),
    flight: flightDetailsSchema.nullable().optional(),
    planContent: schedulePlanContentSchema.nullable().optional(),
    durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
    afterScheduleId: foundationUuidSchema.nullable().optional(),
    estimatedCost: decimalExpenseSchema.nullable().optional(),
    category: z.string().trim().max(40).nullable().optional(),
    googlePlaceId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,200}$|^$/)
      .optional(),
  })
  .strict()
  .refine((input) => {
    // 항공편 상세는 이동 일정에만 연결할 수 있다.
    return !input.flight || input.type === 'TRANSPORT';
  }, '항공편은 이동 일정으로 등록해 주세요.');
export const expenseInputSchema = z
  .object({
    id: foundationUuidSchema,
    dayId: optionalId,
    scheduleId: optionalId,
    title,
    amount: z.string(),
    currency: supportedCurrencySchema,
    category: z.enum([
      'food',
      'transport',
      'stay',
      'activity',
      'shopping',
      'etc',
    ]),
    isActual: z.boolean(),
  })
  .strict()
  .refine(
    (value) => {
      // 통화별 소수 규칙은 공통 검증을 사용한다.
      return decimalExpenseSchema.safeParse({
        amount: value.amount,
        currency: value.currency,
      }).success;
    },
    { message: '0보다 큰 숫자만 입력해 주세요.', path: ['amount'] },
  );
// 원문 메뉴명과 인식된 수량·가격만 저장하며 알 수 없는 숫자는 비워 둔다.
export const receiptItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    quantity: z.number().int().positive().max(10000).nullable(),
    unitPrice: z.string().regex(/^$|^\d{1,12}(?:\.\d{1,2})?$/),
    amount: z.string().regex(/^$|^\d{1,12}(?:\.\d{1,2})?$/),
  })
  .strict();
export const receiptCategorySchema = z.enum([
  'food',
  'transport',
  'stay',
  'activity',
  'shopping',
  'etc',
]);
const receiptTimeSchema = z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/);
// 공급자 결과도 서버와 앱에서 같은 확인용 초안 계약으로 검증한다.
export const receiptDraftSchema = z.object({
  rawText: z.string().max(10000),
  merchant: z.string().max(100),
  address: z.string().max(200).default(''),
  transactionDate: z.union([calendarDateSchema, z.literal('')]),
  transactionTime: receiptTimeSchema.default(''),
  amount: z.string().regex(/^$|^\d{1,12}(?:\.\d{1,2})?$/),
  currency: z.string().trim().max(12).default(''),
  category: receiptCategorySchema.default('etc'),
  items: z.array(receiptItemSchema).max(50).default([]),
  warnings: z.array(z.string().max(200)).max(12).default([]),
  needsConfirmation: z.literal(true),
});
export const receiptInputSchema = z
  .object({
    id: foundationUuidSchema,
    dayId: foundationUuidSchema,
    scheduleId: optionalId,
    mediaId: foundationUuidSchema,
    keepPhoto: z.boolean().optional(),
    merchant: title,
    transactionDate: calendarDateSchema,
    amount: z.string(),
    currency: supportedCurrencySchema,
    details: z.string().max(1000).default(''),
    address: z.string().max(200).default(''),
    transactionTime: receiptTimeSchema.default(''),
    items: z.array(receiptItemSchema).max(50).default([]),
    category: receiptCategorySchema.default('food'),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      !decimalExpenseSchema.safeParse({
        amount: value.amount,
        currency: value.currency,
      }).success
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount'],
        message: '결제 통화에 맞는 총액을 입력해 주세요.',
      });
    value.items.forEach((item, index) => {
      for (const key of ['unitPrice', 'amount'] as const) {
        const amount = item[key];
        if (
          amount &&
          !(
            Number(amount) === 0 &&
            (isDecimalCurrency(value.currency) || !amount.includes('.'))
          ) &&
          !decimalExpenseSchema.safeParse({ amount, currency: value.currency })
            .success
        )
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['items', index, key],
            message: '결제 통화에 맞는 금액을 입력해 주세요.',
          });
      }
    });
  });
// 명령별 허용 필드와 기본값을 서버와 화면에서 함께 사용한다.
export const workspaceCommandSchema = z.discriminatedUnion('operation', [
  z
    .object({ operation: z.literal('planner.save'), input: plannerSaveSchema })
    .strict(),
  z
    .object({
      operation: z.literal('day.plan'),
      input: z
        .object({
          dayId: foundationUuidSchema,
          planTitle: z.string().max(200),
          planConcept: z.string().max(2000),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('schedule.save'),
      input: scheduleInputSchema,
    })
    .strict(),
  z
    .object({ operation: z.literal('schedule.delete'), input: idInput })
    .strict(),
  z
    .object({
      operation: z.literal('schedule.reorder'),
      input: z
        .object({
          dayId: foundationUuidSchema,
          ids: z
            .array(foundationUuidSchema)
            .max(10000)
            .refine((ids) => {
              // 한 일정을 두 번 포함한 순서 변경은 거부한다.
              return new Set(ids).size === ids.length;
            }),
        })
        .strict(),
    })
    .strict(),
  z
    .object({ operation: z.literal('expense.save'), input: expenseInputSchema })
    .strict(),
  z.object({ operation: z.literal('expense.delete'), input: idInput }).strict(),
  z
    .object({
      operation: z.literal('trip.update'),
      input: z
        .object({
          title: tripTitleInputSchema,
          country: z.string().trim().min(1).max(50),
          city: z.string().trim().max(50),
          status: z.enum(['DRAFT', 'PLANNED', 'IN_PROGRESS', 'COMPLETED']),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('trip.period'),
      input: z
        .object({ startDate: calendarDateSchema, endDate: calendarDateSchema })
        .strict()
        .refine(isAllowedTripPeriod),
    })
    .strict(),
  z
    .object({
      operation: z.literal('trip.destinations'),
      input: destinationsInputSchema,
    })
    .strict(),
  z
    .object({ operation: z.literal('schedule.route'), input: travelLegSchema })
    .strict(),
  z
    .object({
      operation: z.literal('media.register'),
      input: z
        .object({
          id: foundationUuidSchema,
          scheduleId: optionalId,
          path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png)$/),
          purpose: z.enum(['photo', 'receipt']),
          mimeType: z.enum(['image/jpeg', 'image/png']),
        })
        .strict(),
    })
    .strict(),
  z.object({ operation: z.literal('media.delete'), input: idInput }).strict(),
  z
    .object({
      operation: z.literal('receipt.confirm'),
      input: receiptInputSchema,
    })
    .strict(),
  z.object({ operation: z.literal('receipt.delete'), input: idInput }).strict(),
  z
    .object({
      operation: z.literal('receipt.update'),
      input: receiptInputSchema,
    })
    .strict(),
  z
    .object({
      operation: z.literal('invite.create'),
      input: z.object({ role: roles }).strict(),
    })
    .strict(),
  z.object({ operation: z.literal('invite.revoke'), input: idInput }).strict(),
  z
    .object({
      operation: z.literal('member.role'),
      input: z.object({ userId: foundationUuidSchema, role: roles }).strict(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('member.remove'),
      input: z.object({ userId: foundationUuidSchema }).strict(),
    })
    .strict(),
  z
    .object({
      operation: z.literal('community.publish'),
      input: z
        .object({
          title,
          body: z.string().max(2000),
          kind: z.enum(['plan', 'record']).optional(),
          scheduleIds: z.array(foundationUuidSchema).max(300),
          photoIds: z.array(foundationUuidSchema).max(30),
          includeCosts: z.boolean(),
          includeReceiptItems: z.boolean().optional(),
        })
        .strict()
        .refine((input) => {
          // 계획 공유에는 사용자가 명시적으로 고른 일정이 필요하다.
          return input.kind !== 'plan' || input.scheduleIds.length > 0;
        }, '공유할 여행 일정을 선택해 주세요.'),
    })
    .strict(),
  z
    .object({
      operation: z.literal('community.withdraw'),
      input: z.object({}).strict(),
    })
    .strict(),
]);
export type WorkspaceCommand = z.infer<typeof workspaceCommandSchema>;
export const acceptInviteSchema = z
  .object({ token: z.string().regex(/^[0-9a-f]{64}$/) })
  .strict();
export const receiptOcrSchema = z
  .object({ mediaId: foundationUuidSchema })
  .strict();
export const reportSchema = z
  .object({
    postId: foundationUuidSchema,
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

// 불완전한 서버 결과를 화면 데이터로 사용하지 않는다.
export const workspaceTripSchema = z.object({
  dateMode: z.enum(['fixed', 'undated']).optional(),
  dayCount: z.number().int().min(1).max(30).optional(),
  destinations: tripDestinationsSchema.optional(),
  id: foundationUuidSchema,
  ownerId: foundationUuidSchema,
  title: z.string(),
  country: z.string(),
  city: z.string(),
  startDate: z.union([calendarDateSchema, z.literal('')]),
  endDate: z.union([calendarDateSchema, z.literal('')]),
  timezone: z.string(),
  defaultCurrency: supportedCurrencySchema,
  coverColor: z.string(),
  status: z.enum(['DRAFT', 'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED']),
  version: z.number().int().positive(),
});
export const workspaceSnapshotSchema = z.object({
  travelLegs: z.array(travelLegSchema).max(10000).optional(),
  trip: workspaceTripSchema,
  myRole: z.enum(['owner', 'editor', 'viewer']),
  days: z.array(
    z.object({
      id: foundationUuidSchema,
      dayNumber: z.number(),
      tripDate: z.union([calendarDateSchema, z.literal('')]),
      conditions: dayConditionsSchema.optional(),
      destinationId: foundationUuidSchema.optional(),
      planTitle: z.string().max(200).optional(),
      planConcept: z.string().max(2000).optional(),
    }),
  ),
  itinerary: z.array(
    z.object({
      id: foundationUuidSchema,
      dayId: foundationUuidSchema,
      title: z.string(),
      type: z.enum([
        'PLACE',
        'TRANSPORT',
        'STAY',
        'RESERVATION',
        'TODO',
        'MEMO',
      ]),
      timeSlot: z.string().nullable(),
      sortOrder: z.number(),
      memo: z.string().nullable(),
      address: z.string(),
      location: scheduleLocationSchema.nullable().optional(),
      flight: flightDetailsSchema.nullable().optional(),
      planContent: schedulePlanContentSchema.nullable().optional(),
      durationMinutes: z.number().int().min(0).max(1440).nullable().optional(),
      category: z.string().trim().max(40).nullable().optional(),
      googlePlaceId: z
        .string()
        .regex(/^[A-Za-z0-9_-]{1,200}$/)
        .optional(),
    }),
  ),
  expenses: z.array(
    z.object({
      id: foundationUuidSchema,
      title: z.string(),
      amount: z.string(),
      currency: supportedCurrencySchema,
      isActual: z.boolean(),
      dayId: z.string().nullable(),
      scheduleId: z.string().nullable(),
      category: z.string(),
      source: z.string(),
    }),
  ),
  checklists: z.array(
    z.object({
      id: foundationUuidSchema,
      title: z.string(),
      isCompleted: z.boolean(),
    }),
  ),
  members: z.array(
    z.object({
      memberId: foundationUuidSchema,
      userId: foundationUuidSchema,
      nickname: z.string(),
      role: z.enum(['owner', 'editor', 'viewer']),
      isMe: z.boolean(),
    }),
  ),
  media: z.array(
    z.object({
      id: foundationUuidSchema,
      path: z.string(),
      purpose: z.enum(['photo', 'receipt']),
      scheduleId: z.string().nullable(),
    }),
  ),
  receipts: z.array(
    z.object({
      id: foundationUuidSchema,
      scheduleId: foundationUuidSchema,
      mediaId: foundationUuidSchema,
      keepPhoto: z.boolean().default(true),
      merchant: z.string(),
      date: calendarDateSchema,
      amount: z.string(),
      currency: supportedCurrencySchema,
      details: z.string(),
      address: z.string().default(''),
      transactionTime: receiptTimeSchema.default(''),
      items: z.array(receiptItemSchema).max(50).default([]),
      category: receiptCategorySchema.default('food'),
    }),
  ),
  invites: z.array(
    z.object({
      id: foundationUuidSchema,
      role: z.enum(['owner', 'editor', 'viewer']),
      expiresAt: z.string(),
      revokedAt: z.string().nullable(),
      usedAt: z.string().nullable(),
    }),
  ),
  postId: z.string().nullable(),
});
export const communityPostSchema = z.object({
  kind: z.enum(['plan', 'record']).optional(),
  id: foundationUuidSchema,
  authorId: foundationUuidSchema,
  author: z.string(),
  title: z.string(),
  body: z.string(),
  publishedAt: z.string(),
  photoPaths: z.array(z.string()),
  snapshot: z.object({
    destinations: tripDestinationsSchema.optional(),
    travelLegs: z.array(publicTravelLegSchema).max(10000).optional(),
    days: z
      .array(
        z.object({
          dayNumber: z.number().int().positive(),
          destinationId: foundationUuidSchema.optional(),
          date: calendarDateSchema,
          planTitle: z.string().max(200).optional(),
          planConcept: z.string().max(2000).optional(),
        }),
      )
      .optional(),
    country: z.string(),
    city: z.string(),
    startDate: calendarDateSchema,
    endDate: calendarDateSchema,
    itinerary: z.array(
      z.object({
        id: foundationUuidSchema.optional(),
        dayNumber: z.number().int().positive().optional(),
        sortOrder: z.number().int().positive().optional(),
        type: z
          .enum(['PLACE', 'TRANSPORT', 'STAY', 'RESERVATION', 'TODO', 'MEMO'])
          .optional(),
        category: z.string().trim().max(40).nullable().optional(),
        planContent: schedulePlanContentSchema.nullable().optional(),
        googlePlaceId: z
          .string()
          .regex(/^[A-Za-z0-9_-]{1,200}$/)
          .optional(),
        title: z.string(),
        date: calendarDateSchema,
        timeSlot: z.string().nullable(),
        address: z.string(),
        hasReceipt: z.boolean().optional(),
        receiptPreview: z
          .array(
            z.object({
              currency: supportedCurrencySchema,
              totalAmount: z.string().optional(),
              items: z
                .array(
                  z.object({
                    name: z.string(),
                    quantity: z.number().int().positive().nullable().optional(),
                    unitPrice: z.string().optional(),
                    amount: z.string().optional(),
                  }),
                )
                .optional(),
            }),
          )
          .optional(),
      }),
    ),
    costs: z.object({
      KRW: z.string().optional(),
      JPY: z.string().optional(),
      USD: z.string().optional(),
      TWD: z.string().optional(),
      VND: z.string().optional(),
      THB: z.string().optional(),
      CNY: z.string().optional(),
      SGD: z.string().optional(),
    }),
  }),
});
