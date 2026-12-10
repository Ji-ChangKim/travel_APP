import type { Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  kpiEventBatchSchema,
  kpiSummaryQuerySchema,
} from '@wherego/validation';
import type { ApiEnvironment } from '../../shared/types';
import { rejectRequest } from '../../shared/errors';

type ApiContext = Context<ApiEnvironment>;

type DailySummaryRow = {
  event_date: string;
  event_name: string;
  actor_mode: string;
  platform: string;
  event_count: number;
  unique_sessions: number;
};

type FunnelRow = {
  event_name: string;
  event_count: number;
  unique_sessions: number;
};

function defaultRange(now = new Date()): { from: string; to: string } {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - 6 * 86400000)
    .toISOString()
    .slice(0, 10);
  return { from, to };
}

function requireDb(c: ApiContext): D1Database {
  return c.env.DB || rejectRequest('CONFIGURATION_REQUIRED');
}

// 비로그인·게스트·회원 공통으로 개인정보 없는 정형 KPI 이벤트만 저장한다.
async function recordKpiEvents(c: ApiContext): Promise<Response> {
  const db = requireDb(c);
  const raw = await c.req
    .json<unknown>()
    .catch(() => rejectRequest('INVALID_JSON'));
  const { events } = kpiEventBatchSchema.parse(raw);
  const receivedAt = Date.now();
  const statements = events.map((event) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO product_kpi_events(
          event_id, event_date, event_name, session_key, actor_mode, platform, locale,
          city_key, date_mode, day_count_bucket, ad_placement, ad_mode, occurred_at, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        event.eventId,
        event.occurredAt.slice(0, 10),
        event.eventName,
        event.sessionKey,
        event.actorMode,
        event.platform,
        event.locale,
        event.cityKey ?? null,
        event.dateMode ?? null,
        event.dayCountBucket ?? null,
        event.adPlacement ?? null,
        event.adMode ?? null,
        event.occurredAt,
        receivedAt,
      ),
  );
  const results = await db.batch(statements);
  const stored = results.reduce(
    (sum, item) => sum + Number(item.meta?.changes ?? 0),
    0,
  );
  return c.json(
    {
      data: {
        accepted: events.length,
        stored,
        deduplicated: events.length - stored,
      },
      meta: { requestId: c.get('requestId') },
    },
    202,
  );
}

// 출시 직후 일별 퍼널 전환율과 광고 노출·실패 지표를 한 번에 점검한다.
async function readKpiSummary(c: ApiContext): Promise<Response> {
  if (c.get('session').isAnonymous) rejectRequest('AUTH_REQUIRED');
  const db = requireDb(c);
  const parsed = kpiSummaryQuerySchema.parse(c.req.query());
  const fallback = defaultRange();
  const from = parsed.from ?? fallback.from;
  const to = parsed.to ?? fallback.to;

  const [dailyResult, funnelResult] = await Promise.all([
    db
      .prepare(
        `SELECT event_date, event_name, actor_mode, platform, event_count, unique_sessions
         FROM daily_kpi_summary
         WHERE event_date >= ? AND event_date <= ?
         ORDER BY event_date DESC, event_name ASC`,
      )
      .bind(from, to)
      .all<DailySummaryRow>(),
    db
      .prepare(
        `SELECT event_name, COUNT(*) AS event_count, COUNT(DISTINCT session_key) AS unique_sessions
         FROM product_kpi_events
         WHERE event_date >= ? AND event_date <= ?
         GROUP BY event_name`,
      )
      .bind(from, to)
      .all<FunnelRow>(),
  ]);

  const byEvent = new Map(
    (funnelResult.results ?? []).map((row) => [
      row.event_name,
      {
        events: Number(row.event_count ?? 0),
        sessions: Number(row.unique_sessions ?? 0),
      },
    ]),
  );
  const sessionsOf = (name: string) => byEvent.get(name)?.sessions ?? 0;
  const eventsOf = (name: string) => byEvent.get(name)?.events ?? 0;
  const appOpenSessions = sessionsOf('app_open');
  const tripCreateSessions = sessionsOf('trip_create');
  const firstSaveSessions = sessionsOf('plan_first_save');

  return c.json({
    data: {
      range: { from, to },
      funnel: {
        appOpenSessions,
        destinationViewSessions: sessionsOf('destination_view'),
        googleAuthSessions: sessionsOf('auth_google_complete'),
        guestStartSessions: sessionsOf('auth_guest_start'),
        tripCreateSessions,
        firstSaveSessions,
        planSaveEvents: eventsOf('plan_save'),
        transitReviewSessions: sessionsOf('transit_review_save'),
        todayDirectionsSessions: sessionsOf('today_directions_open'),
        guestImportSessions: sessionsOf('guest_import_complete'),
        firstSavePerOpenPct:
          appOpenSessions > 0
            ? Number(((firstSaveSessions / appOpenSessions) * 100).toFixed(2))
            : null,
        firstSavePerCreatePct:
          tripCreateSessions > 0
            ? Number(
                ((firstSaveSessions / tripCreateSessions) * 100).toFixed(2),
              )
            : null,
      },
      ads: {
        impressions: eventsOf('ad_impression'),
        clicks: eventsOf('ad_click'),
        failures: eventsOf('ad_fail'),
      },
      daily: (dailyResult.results ?? []).map((row) => ({
        date: row.event_date,
        eventName: row.event_name,
        actorMode: row.actor_mode,
        platform: row.platform,
        events: Number(row.event_count ?? 0),
        uniqueSessions: Number(row.unique_sessions ?? 0),
      })),
    },
    meta: { requestId: c.get('requestId') },
  });
}

export function registerKpiRoutes(
  app: Hono<ApiEnvironment>,
): Hono<ApiEnvironment> {
  return app
    .post(
      '/public/kpi/events',
      bodyLimit({
        maxSize: 16384,
        onError: () => rejectRequest('PAYLOAD_TOO_LARGE'),
      }),
      recordKpiEvents,
    )
    .get('/api/v1/kpi/summary', readKpiSummary);
}
