import { z } from 'zod';

// Google 표시 응답은 영구 일정 입력과 분리한다. 장소 ID 외 원문·좌표를 DB 입력에 복사하지 않는다.
export const plannerGooglePlaceSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
  title: z.string().min(1).max(300),
  address: z.string().max(1000),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
  attributions: z
    .array(
      z.object({
        provider: z.string().max(200),
        providerUri: z
          .string()
          .url()
          .refine((value) => /^https?:\/\//.test(value)),
      }),
    )
    .max(20),
});
export type PlannerGooglePlace = z.infer<typeof plannerGooglePlaceSchema>;

export function googleVisitFields(placeId: string, userQuery: string) {
  return {
    title: userQuery.trim(),
    address: '',
    location: null,
    googlePlaceId: placeId,
  };
}
