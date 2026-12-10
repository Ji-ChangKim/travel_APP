-- 개인정보(이메일·토큰·주소·좌표·IP) 없이 핵심 퍼널과 광고 지표를 집계하는 원장이다.
CREATE TABLE IF NOT EXISTS product_kpi_events (
  event_id TEXT PRIMARY KEY NOT NULL,
  event_date TEXT NOT NULL CHECK(length(event_date) = 10),
  event_name TEXT NOT NULL CHECK(event_name IN (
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
    'ad_fail'
  )),
  session_key TEXT NOT NULL CHECK(length(session_key) BETWEEN 8 AND 64),
  actor_mode TEXT NOT NULL CHECK(actor_mode IN ('member', 'guest', 'anonymous')),
  platform TEXT NOT NULL CHECK(platform IN ('android', 'ios', 'web')),
  locale TEXT NOT NULL CHECK(locale IN ('ko', 'ja', 'en')),
  city_key TEXT,
  date_mode TEXT CHECK(date_mode IS NULL OR date_mode IN ('fixed', 'undated')),
  day_count_bucket TEXT CHECK(day_count_bucket IS NULL OR day_count_bucket IN ('1-2', '3-5', '6-10', '11-30')),
  ad_placement TEXT CHECK(ad_placement IS NULL OR ad_placement IN ('home-feed', 'trip-list', 'destination-guide')),
  ad_mode TEXT CHECK(ad_mode IS NULL OR ad_mode IN ('test', 'production')),
  occurred_at TEXT NOT NULL,
  received_at INTEGER NOT NULL CHECK(received_at > 0)
);

CREATE INDEX IF NOT EXISTS product_kpi_events_date_name
  ON product_kpi_events(event_date, event_name);

CREATE INDEX IF NOT EXISTS product_kpi_events_session
  ON product_kpi_events(event_date, session_key);

CREATE VIEW IF NOT EXISTS daily_kpi_summary AS
SELECT
  event_date,
  event_name,
  actor_mode,
  platform,
  COUNT(*) AS event_count,
  COUNT(DISTINCT session_key) AS unique_sessions
FROM product_kpi_events
GROUP BY event_date, event_name, actor_mode, platform;
