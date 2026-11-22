import type { Context } from 'hono';
import { z } from 'zod';
import { workspaceSnapshotSchema } from '@wherego/validation';
import { database } from '../../infrastructure/storage/cloudStore';
import { rejectRequest } from '../../shared/errors';
import type { ApiEnvironment } from '../../shared/types';

// 공용 추천이나 공급자 조회 대신 현재 소유자의 저장된 장소만 반환한다.
export async function ownedPlaces(
  c: Context<ApiEnvironment>,
): Promise<Response> {
  const session = c.get('session');
  if (session.isAnonymous) return rejectRequest('AUTH_REQUIRED');
  const query = z
    .string()
    .trim()
    .max(100)
    .parse(c.req.query('q') || '');
  const rows = await database(c.env)
    .prepare(
      `
    SELECT t.id AS tripId,
      json_extract(t.snapshot,'$.trip.country') AS country,
      json_extract(t.snapshot,'$.trip.city') AS city,
      p.value AS visit
    FROM trips t, json_each(t.snapshot,'$.itinerary') p
    WHERE t.owner_id=?1 AND json_extract(p.value,'$.type') IN ('PLACE','STAY')
      AND (?2='' OR instr(lower(json_extract(p.value,'$.title') || ' ' || coalesce(json_extract(p.value,'$.address'),'') || ' ' || json_extract(t.snapshot,'$.trip.city')),lower(?2))>0)
    ORDER BY t.id,json_extract(p.value,'$.sortOrder'),json_extract(p.value,'$.id')
    LIMIT 100
  `,
    )
    .bind(session.userId, query)
    .all<{ tripId: string; country: string; city: string; visit: string }>();
  const schema = workspaceSnapshotSchema.shape.itinerary.element;
  return c.json({
    data: rows.results.map((row) => ({
      tripId: row.tripId,
      country: row.country,
      city: row.city,
      visit: schema.parse(JSON.parse(row.visit)),
    })),
    meta: { requestId: c.get('requestId') },
  });
}
