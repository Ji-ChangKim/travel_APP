import test from 'node:test';
import assert from 'node:assert/strict';
import { kpiEventItemSchema, toKpiDayCountBucket } from '@wherego/validation';
import { LEGAL_POLICY_VERSION, getLegalDocument } from '@wherego/domain';
import {
  ADMOB_TEST_BANNER_IDS,
  isValidAdMobPublisherId,
  isValidAdMobUnitId,
  resolveAdSlotConfig,
} from '../../apps/mobile/src/features/ads/model/adPolicy';
import { plannerDatabaseEnabled } from '../../apps/mobile/src/services/deviceDatabasePolicy';

test('광고 슬롯 정책은 탐색·목록 3곳만 허용하고 로그인·생성·일정편집·기록편집·계정삭제 화면을 원천 차단한다', () => {
  for (const blocked of [
    'auth',
    'onboarding',
    'trip-create',
    'itinerary-edit',
    'record-edit',
    'account-delete',
  ] as const) {
    assert.deepEqual(
      resolveAdSlotConfig(blocked, 'android', {
        mode: 'test',
        online: true,
      }),
      { enabled: false, reason: 'blocked-screen' },
    );
  }

  const testConfig = resolveAdSlotConfig('home-feed', 'android', {
    mode: 'test',
    online: true,
  });
  assert.deepEqual(testConfig, {
    enabled: true,
    mode: 'test',
    placement: 'home-feed',
    unitId: ADMOB_TEST_BANNER_IDS.android,
    isTestAd: true,
  });
});

test('운영(production) 광고 모드는 오프라인·미설정·시험용 Unit ID 오주입을 모두 차단하고 유효한 운영 ID만 통과시킨다', () => {
  assert.deepEqual(
    resolveAdSlotConfig('trip-list', 'android', {
      mode: 'production',
      androidBannerUnitId: '',
      online: true,
    }),
    { enabled: false, reason: 'missing-unit-id' },
  );

  assert.deepEqual(
    resolveAdSlotConfig('trip-list', 'android', {
      mode: 'production',
      androidBannerUnitId: ADMOB_TEST_BANNER_IDS.android,
      online: true,
    }),
    { enabled: false, reason: 'test-unit-in-production' },
  );

  assert.deepEqual(
    resolveAdSlotConfig('trip-list', 'android', {
      mode: 'production',
      androidBannerUnitId: 'ca-app-pub-1234567890123456/9876543210',
      online: false,
    }),
    { enabled: false, reason: 'offline' },
  );

  const live = resolveAdSlotConfig('destination-guide', 'ios', {
    mode: 'production',
    iosBannerUnitId: 'ca-app-pub-1234567890123456/9876543210',
    online: true,
  });
  assert.deepEqual(live, {
    enabled: true,
    mode: 'production',
    placement: 'destination-guide',
    unitId: 'ca-app-pub-1234567890123456/9876543210',
    isTestAd: false,
  });

  assert.equal(isValidAdMobPublisherId('pub-1234567890123456'), true);
  assert.equal(isValidAdMobPublisherId('ca-app-pub-1234'), false);
  assert.equal(
    isValidAdMobUnitId('ca-app-pub-1234567890123456/9876543210'),
    true,
  );
});

test('Zero-PII KPI 스키마와 기기 SQLite 활성화 상태가 출시 기준을 충족한다', () => {
  assert.equal(plannerDatabaseEnabled, true);
  assert.equal(toKpiDayCountBucket(1), '1-2');
  assert.equal(toKpiDayCountBucket(4), '3-5');
  assert.equal(toKpiDayCountBucket(8), '6-10');
  assert.equal(toKpiDayCountBucket(15), '11-30');
  assert.equal(toKpiDayCountBucket(0), undefined);

  const valid = kpiEventItemSchema.safeParse({
    eventId: '00000000-0000-4000-8000-000000000099',
    eventName: 'plan_first_save',
    sessionKey: 'anon_session_key_20261210',
    actorMode: 'member',
    platform: 'android',
    locale: 'ko',
    occurredAt: '2026-12-10T12:00:00.000Z',
    dateMode: 'fixed',
    dayCountBucket: '3-5',
  });
  assert.equal(valid.success, true);

  const leakedEmail = kpiEventItemSchema.safeParse({
    eventId: '00000000-0000-4000-8000-000000000099',
    eventName: 'app_open',
    sessionKey: 'traveler@gmail.com',
    actorMode: 'member',
    platform: 'android',
    locale: 'ko',
    occurredAt: '2026-12-10T12:00:00.000Z',
  });
  assert.equal(leakedEmail.success, false);
});

test('이용약관·개인정보 처리방침·계정 삭제 안내가 한·영·일 3개 언어 모두 내장되어 스토어 기준을 충족한다', () => {
  assert.equal(LEGAL_POLICY_VERSION, '2026-12-11');
  for (const locale of ['ko', 'en', 'ja'] as const) {
    for (const kind of ['terms', 'privacy', 'account-deletion'] as const) {
      const doc = getLegalDocument(kind, locale);
      assert.ok(doc.title.length > 0);
      assert.ok(doc.summaryBullets.length >= 2);
      assert.ok(doc.articles.length >= 1);
    }
  }
  const koPrivacy = getLegalDocument('privacy', 'ko');
  assert.equal(koPrivacy.articles.length, 10);
  assert.ok(
    koPrivacy.articles.some((item) => item.body.includes('account-delete-v1')),
  );
  assert.ok(
    koPrivacy.articles.some((item) => item.body.includes('Google AdMob')),
  );
});
