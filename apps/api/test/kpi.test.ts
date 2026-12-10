import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { createApp } from '../src/app';
import { cloudAuth } from '../src/features/auth/cloudAuth';

const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: 'kpi-events',
        modules: true,
        script: 'export default {fetch(){return new Response("ok")}}',
        d1Databases: { DB: 'kpi-events' },
        r2Buckets: ['MEDIA'],
        compatibilityDate: '2026-10-02',
      },
    ],
  }),
);

const app = createApp();
let env: Env & { DB: D1Database; MEDIA: R2Bucket };

before(async () => {
  env = {
    ...(await mf.getBindings<Env>()),
    AUTH_SECRET: 'isolated-kpi-secret-0123456789012345678901234',
    AUTH_BASE_URL: 'https://kpi.test',
    ALLOWED_ORIGINS: 'https://app.test',
    GOOGLE_CLIENT_ID: '',
    KAKAO_CLIENT_ID: '',
    NAVER_CLIENT_ID: '',
  } as typeof env;

  for (const file of readdirSync(new URL('../migrations/', import.meta.url))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const statements = readFileSync(
      new URL('../migrations/' + file, import.meta.url),
      'utf8',
    )
      .replace(/--[^\n]*/g, '')
      .split(/;\s*(?:\r?\n|$)/)
      .filter((statement) => statement.trim());
    await env.DB.batch(
      statements.map((statement) => env.DB.prepare(statement)),
    );
  }
});

after(() => mf.dispose());

async function createMemberToken(): Promise<string> {
  const response = await cloudAuth(env).api.signUpEmail({
    asResponse: true,
    body: {
      name: 'kpi-operator',
      email: `${crypto.randomUUID()}@example.test`,
      password: 'isolated-kpi-password-123',
    },
  });
  const token = response.headers.get('set-auth-token');
  assert.ok(token);
  return token;
}

test('Zero-PII 핵심 퍼널 및 광고 KPI 이벤트를 적재하고 동일 eventId 재시도를 중복 집계하지 않는다', async () => {
  const sessionA = 'session_alpha_0001';
  const sessionB = 'session_bravo_0002';
  const firstEventId = crypto.randomUUID();
  const today = new Date().toISOString().slice(0, 10);
  const ts = `${today}T09:00:00.000Z`;

  const payload = {
    events: [
      {
        eventId: firstEventId,
        eventName: 'app_open',
        sessionKey: sessionA,
        actorMode: 'guest',
        platform: 'android',
        locale: 'ko',
        occurredAt: ts,
      },
      {
        eventId: crypto.randomUUID(),
        eventName: 'destination_view',
        sessionKey: sessionA,
        actorMode: 'guest',
        platform: 'android',
        locale: 'ko',
        occurredAt: ts,
        cityKey: 'osaka',
      },
      {
        eventId: crypto.randomUUID(),
        eventName: 'trip_create',
        sessionKey: sessionA,
        actorMode: 'guest',
        platform: 'android',
        locale: 'ko',
        occurredAt: ts,
        dateMode: 'fixed',
        dayCountBucket: '3-5',
      },
      {
        eventId: crypto.randomUUID(),
        eventName: 'plan_first_save',
        sessionKey: sessionA,
        actorMode: 'guest',
        platform: 'android',
        locale: 'ko',
        occurredAt: ts,
        dateMode: 'fixed',
        dayCountBucket: '3-5',
      },
      {
        eventId: crypto.randomUUID(),
        eventName: 'app_open',
        sessionKey: sessionB,
        actorMode: 'member',
        platform: 'ios',
        locale: 'en',
        occurredAt: ts,
      },
      {
        eventId: crypto.randomUUID(),
        eventName: 'ad_impression',
        sessionKey: sessionB,
        actorMode: 'member',
        platform: 'ios',
        locale: 'en',
        occurredAt: ts,
        adPlacement: 'home-feed',
        adMode: 'test',
      },
    ],
  };

  const first = await app.request(
    '/public/kpi/events',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    env,
  );
  assert.equal(first.status, 202);
  const firstBody = (await first.json()) as {
    data: { accepted: number; stored: number; deduplicated: number };
  };
  assert.deepEqual(firstBody.data, {
    accepted: 6,
    stored: 6,
    deduplicated: 0,
  });

  // 네트워크 응답 유실로 동일 eventId가 재전송되어도 중복 저장되지 않아야 한다.
  const replay = await app.request(
    '/public/kpi/events',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: [payload.events[0]] }),
    },
    env,
  );
  assert.equal(replay.status, 202);
  const replayBody = (await replay.json()) as {
    data: { accepted: number; stored: number; deduplicated: number };
  };
  assert.deepEqual(replayBody.data, {
    accepted: 1,
    stored: 0,
    deduplicated: 1,
  });

  const token = await createMemberToken();
  const summaryRes = await app.request(
    `/api/v1/kpi/summary?from=${today}&to=${today}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
    env,
  );
  assert.equal(summaryRes.status, 200);
  const summary = (await summaryRes.json()) as {
    data: {
      funnel: {
        appOpenSessions: number;
        destinationViewSessions: number;
        tripCreateSessions: number;
        firstSaveSessions: number;
        firstSavePerOpenPct: number | null;
        firstSavePerCreatePct: number | null;
      };
      ads: { impressions: number; clicks: number; failures: number };
    };
  };
  assert.equal(summary.data.funnel.appOpenSessions, 2);
  assert.equal(summary.data.funnel.destinationViewSessions, 1);
  assert.equal(summary.data.funnel.tripCreateSessions, 1);
  assert.equal(summary.data.funnel.firstSaveSessions, 1);
  assert.equal(summary.data.funnel.firstSavePerOpenPct, 50);
  assert.equal(summary.data.funnel.firstSavePerCreatePct, 100);
  assert.deepEqual(summary.data.ads, {
    impressions: 1,
    clicks: 0,
    failures: 0,
  });
});

test('이메일·임의 주소·허용되지 않은 속성이 섞인 KPI 요청은 422로 거부한다', async () => {
  const ts = new Date().toISOString();
  for (const invalidEvent of [
    {
      eventId: crypto.randomUUID(),
      eventName: 'app_open',
      sessionKey: 'user@example.com',
      actorMode: 'member',
      platform: 'android',
      locale: 'ko',
      occurredAt: ts,
    },
    {
      eventId: crypto.randomUUID(),
      eventName: 'destination_view',
      sessionKey: 'valid_session_1234',
      actorMode: 'guest',
      platform: 'android',
      locale: 'ko',
      occurredAt: ts,
      address: '서울시 강남구 상세 숙소 주소',
    },
  ]) {
    const response = await app.request(
      '/public/kpi/events',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: [invalidEvent] }),
      },
      env,
    );
    assert.equal(response.status, 422);
  }
});
