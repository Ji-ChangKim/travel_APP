import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Miniflare,
  convertV4MiniflareOptions,
} from '../../apps/api/node_modules/miniflare/dist/src/index.js';
import { seedLegacyAccount } from '../../tests/fixtures/cloudAccount.mjs';
import { repositoryPath } from '../shared/repository-paths.cjs';

// npm run test:planning:db에서 만든 Worker 번들을 새 로컬 D1에 연결한다.
const origin = 'https://planner.test';
const out = repositoryPath('outputs/planner-launch-api');
const bundle = repositoryPath('apps/api/.release/cloud-test/index.js');
const run = join(out, 'runs', new Date().toISOString().replace(/[:.]/g, '-'));
const secret = randomBytes(48).toString('hex');
const sites = [
  ['대한민국', '서울', 'Asia/Seoul', '서울역'],
  ['日本', '東京', 'Asia/Tokyo', '東京駅'],
  ['United States', 'New York', 'America/New_York', 'Grand Central Terminal'],
];
mkdirSync(run, { recursive: true });
const evidence = {
  workerSha256: createHash('sha256').update(readFileSync(bundle)).digest('hex'),
  migrations: [],
  trips: [],
  requests: [],
  restarted: false,
};

function startWorker() {
  return new Miniflare(
    convertV4MiniflareOptions({
      resourcePersistencePath: join(run, 'd1'),
      workers: [
        {
          name: 'planner-api',
          modules: true,
          scriptPath: bundle,
          compatibilityDate: '2026-10-02',
          compatibilityFlags: ['nodejs_compat'],
          d1Databases: { DB: 'planner-local' },
          r2Buckets: ['MEDIA'],
          bindings: {
            AUTH_SECRET: secret,
            AUTH_BASE_URL: origin,
            ALLOWED_ORIGINS: 'https://app.test',
            SUPABASE_URL: '',
            SUPABASE_ANON_KEY: '',
          },
        },
      ],
    }),
  );
}

async function migrate(worker) {
  const db = await worker.getD1Database('DB');
  const dir = repositoryPath('apps/api/migrations');
  for (const name of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync(join(dir, name), 'utf8');
    await db.batch(
      sql
        .replace(/--[^\n]*/g, '')
        .split(/;\s*(?:\r?\n|$)/)
        .filter((part) => part.trim())
        .map((part) => db.prepare(part)),
    );
    evidence.migrations.push(name);
  }
}

async function request(worker, token, route, expected, body, headers = {}) {
  const method = body === undefined ? 'GET' : 'POST';
  const response = await worker.dispatchFetch(origin + '/api/v1' + route, {
    method,
    headers: {
      Origin: 'https://app.test',
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  evidence.requests.push({
    method,
    route: route.split('?')[0].replace(/[a-f0-9-]{36}/g, ':id'),
    status: response.status,
    error: data.error?.code,
  });
  assert.equal(response.status, expected, data.error?.code);
  return data;
}

async function verifyTrip(worker, token, [country, city, timezone, title]) {
  const trip = {
    country,
    city,
    timezone,
    title: city + ' 3일',
    startDate: '2026-11-26',
    endDate: '2026-11-28',
  };
  const createHeaders = { 'Idempotency-Key': randomUUID() };
  const {
    data: { tripId },
  } = await request(worker, token, '/trips', 201, trip, createHeaders);
  const retry = await request(
    worker,
    token,
    '/trips',
    200,
    trip,
    createHeaders,
  );
  assert.equal(retry.data.tripId, tripId);
  assert.equal(retry.meta.replayed, true);
  const route = '/trips/' + tripId;
  const { data: snapshot } = await request(
    worker,
    token,
    route + '/workspace',
    200,
  );
  assert.equal(snapshot.days.length, 3);
  const visit = {
    id: randomUUID(),
    dayId: snapshot.days[1].id,
    title,
    type: 'PLACE',
    address: '',
    timeSlot: '10:00',
    sortOrder: 1,
    durationMinutes: 45,
    memo: '현지 시각',
  };
  const command = {
    operation: 'planner.save',
    input: {
      trip: { ...trip, dateMode: 'fixed', dayCount: 3 },
      days: snapshot.days.map(({ id, dayNumber, tripDate }) => ({
        id,
        dayNumber,
        tripDate,
      })),
      itinerary: [visit],
    },
  };
  const headers = {
    'Idempotency-Key': randomUUID(),
    'If-Match': '"trip:' + tripId + ':' + snapshot.trip.version + '"',
  };
  await request(worker, token, route + '/commands', 200, command, headers);
  const replay = await request(
    worker,
    token,
    route + '/commands',
    200,
    command,
    headers,
  );
  assert.equal(replay.meta.replayed, true);
  const conflict = await request(
    worker,
    token,
    route + '/commands',
    409,
    command,
    {
      ...headers,
      'Idempotency-Key': randomUUID(),
    },
  );
  assert.equal(conflict.error.code, 'VERSION_CONFLICT');
  const { data: saved } = await request(
    worker,
    token,
    route + '/workspace',
    200,
  );
  assert.equal(saved.trip.version, snapshot.trip.version + 1);
  assert.equal(saved.itinerary.length, 1);
  assert.equal(saved.itinerary[0].dayId, saved.days[1].id);
  assert.equal(saved.itinerary[0].durationMinutes, visit.durationMinutes);
  assert.equal(saved.itinerary[0].timeSlot, visit.timeSlot);
  assert.equal(saved.itinerary[0].title, title);
  assert.equal(saved.trip.timezone, timezone);
  const owned = await request(
    worker,
    token,
    '/planner/places?q=' + encodeURIComponent(title),
    200,
  );
  assert.ok(
    owned.data.some((p) => p.tripId === tripId && p.visit.id === visit.id),
  );
  evidence.trips.push({
    city,
    timezone,
    days: saved.days.length,
    title,
    dayNumber: 2,
    durationMinutes: visit.durationMinutes,
    version: saved.trip.version,
  });
  return { route, saved };
}

let worker = startWorker();
try {
  await migrate(worker);
  // 실제 로그인 공급자에는 연결하지 않고 로컬 검수용 세션으로 HTTP 권한을 검사한다.
  const response = await seedLegacyAccount(worker, {
    name: '여행 검수',
    email: randomUUID() + '@example.test',
    password: randomBytes(32).toString('hex'),
  });
  assert.equal(response.status, 200);
  const token = response.headers.get('set-auth-token');
  assert.ok(token);
  const saved = [];
  for (const site of sites) saved.push(await verifyTrip(worker, token, site));
  await worker.dispose();
  worker = startWorker();
  for (const { route, saved: snapshot } of saved) {
    const reloaded = await request(worker, token, route + '/workspace', 200);
    assert.deepEqual(reloaded.data, snapshot);
  }
  evidence.restarted = true;
  console.log(
    '로컬 D1 초기화, 3개 도시 저장·재시도·충돌·서버 재시작 후 재조회 통과',
  );
} finally {
  await worker.dispose();
  writeFileSync(
    join(run, 'verification.json'),
    JSON.stringify(evidence, null, 2) + '\n',
  );
  console.log(join(run, 'verification.json'));
}
