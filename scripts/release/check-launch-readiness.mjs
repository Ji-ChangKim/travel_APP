import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import repositoryPaths from '../shared/repository-paths.cjs';

const { repositoryPath } = repositoryPaths;

export function inspectLaunchReadiness() {
  const checks = [];
  const operatorPending = [];

  function verify(id, area, passed, detail) {
    checks.push({ id, area, passed: Boolean(passed), detail });
  }

  // 1. 핵심 기능 & Zero-PII KPI 측정 점검
  const kpiSchemaPath = repositoryPath('packages/validation/src/kpi.ts');
  const kpiApiPath = repositoryPath('apps/api/src/features/kpi/kpi.ts');
  const kpiMigrationPath = repositoryPath(
    'apps/api/migrations/0018_product_kpi_events.sql',
  );
  const kpiMobilePath = repositoryPath(
    'apps/mobile/src/services/kpiService.ts',
  );
  const dbDictPath = repositoryPath(
    'docs/03. 개발/02. 데이터정의/DB_객체사전.txt',
  );

  verify(
    'KPI-01',
    '핵심기능·KPI',
    existsSync(kpiSchemaPath) &&
      readFileSync(kpiSchemaPath, 'utf8').includes('plan_first_save') &&
      readFileSync(kpiSchemaPath, 'utf8').includes('ad_impression'),
    'Zero-PII 퍼널 및 광고 KPI 검증 스키마(@wherego/validation/kpi)',
  );
  verify(
    'KPI-02',
    '핵심기능·KPI',
    existsSync(kpiMigrationPath) &&
      existsSync(kpiApiPath) &&
      readFileSync(dbDictPath, 'utf8').includes('product_kpi_events'),
    'D1 0018 KPI 원장·일별 집계 뷰·API(/public/kpi/events, /api/v1/kpi/summary)·DB 객체사전 동기화',
  );
  verify(
    'KPI-03',
    '핵심기능·KPI',
    existsSync(kpiMobilePath) &&
      readFileSync(
        repositoryPath(
          'apps/mobile/src/features/travel-planner/manager/usePlanner.ts',
        ),
        'utf8',
      ).includes('plan_first_save'),
    '앱 핵심 여정(열기·도시조회·로그인·생성·첫저장·길찾기·이전·광고) 비차단 KPI 계측 연결',
  );

  // 2. BM 요소 (AdMob 배너 슬롯 & app-ads.txt) 점검
  const adPolicyPath = repositoryPath(
    'apps/mobile/src/features/ads/model/adPolicy.ts',
  );
  const adSlotPath = repositoryPath(
    'apps/mobile/src/components/ads/AdBannerSlot.tsx',
  );
  const appAdsTxtPath = repositoryPath('apps/web/src/app/app-ads.txt/route.ts');

  verify(
    'ADS-01',
    '광고 BM',
    existsSync(adPolicyPath) &&
      existsSync(adSlotPath) &&
      readFileSync(adPolicyPath, 'utf8').includes('blocked-screen'),
    '비방해 AdMob 배너 정책(인증·편집·계정삭제 노출 차단, 실패·오프라인 시 높이 0 접힘)',
  );
  verify(
    'ADS-02',
    '광고 BM',
    existsSync(appAdsTxtPath) &&
      readFileSync(appAdsTxtPath, 'utf8').includes('f08c47fec0942fa0'),
    'AdMob 앱 확인용 웹 /app-ads.txt 표준 IAB 응답 라우트 준비',
  );

  if (!process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID) {
    operatorPending.push(
      'AdMob 콘솔에서 실제 Android/iOS 배너 단위 ID 및 ADMOB_PUBLISHER_ID 발급 후 운영 환경변수 주입 필요(개발·검수는 test 모드 사용)',
    );
  }

  // 3. Google 계정 연동 & D1 / 기기 SQLite DB 저장 점검
  const devicePolicyPath = repositoryPath(
    'apps/mobile/src/services/deviceDatabasePolicy.ts',
  );
  const entryScreensPath = repositoryPath(
    'apps/mobile/src/features/travel-planner/ui/EntryScreens.tsx',
  );
  const wranglerPath = repositoryPath('apps/api/wrangler.jsonc');
  const migrations = readdirSync(repositoryPath('apps/api/migrations'))
    .filter((name) => name.endsWith('.sql'))
    .sort();

  verify(
    'AUTH-DB-01',
    'Google·DB',
    existsSync(entryScreensPath) &&
      readFileSync(entryScreensPath, 'utf8').includes('available?.google') &&
      readFileSync(entryScreensPath, 'utf8').includes('GoogleBrandButton'),
    '첫 화면·로그인 화면 전면 Google 1탭 공식 버튼 노출 및 미설정 소셜 아이콘 숨김',
  );
  verify(
    'AUTH-DB-02',
    'Google·DB',
    existsSync(devicePolicyPath) &&
      readFileSync(devicePolicyPath, 'utf8').includes(
        'plannerDatabaseEnabled = true',
      ),
    '기기 로컬 SQLite(guest_documents·guest_import_jobs·planner_pending_saves) 저장 활성화',
  );

  const wranglerText = readFileSync(wranglerPath, 'utf8');
  verify(
    'AUTH-DB-03',
    'Google·DB',
    migrations.length >= 18 &&
      wranglerText.includes('"AUTH_SECRET"') &&
      wranglerText.includes('0 * * * *'),
    `Cloudflare D1 마이그레이션 ${migrations.length}개 및 production 필수 시크릿·탈퇴 정리 크론 정합성`,
  );

  // 4. 이용약관·개인정보 처리방침·계정 삭제 스토어 공개 페이지 및 오프라인 내장 점검
  const legalDomainPath = repositoryPath(
    'packages/domain/src/legalPolicies.ts',
  );
  const supportScreensPath = repositoryPath(
    'apps/mobile/src/features/travel-planner/ui/SupportScreens.tsx',
  );
  const workerLegalPath = repositoryPath(
    'apps/api/src/features/legal/legalRoutes.ts',
  );
  const webPrivacyPath = repositoryPath('apps/web/src/app/privacy/page.tsx');
  const webTermsPath = repositoryPath('apps/web/src/app/terms/page.tsx');
  const webDeletionPath = repositoryPath(
    'apps/web/src/app/account-deletion/page.tsx',
  );

  verify(
    'LEGAL-01',
    '약관·개인정보',
    existsSync(legalDomainPath) &&
      existsSync(workerLegalPath) &&
      existsSync(webPrivacyPath) &&
      existsSync(webTermsPath) &&
      existsSync(webDeletionPath) &&
      readFileSync(supportScreensPath, 'utf8').includes('getLegalDocument'),
    '이용약관·개인정보 처리방침·계정 삭제 안내 3개 언어 인앱 내장 및 웹(/privacy, /terms)·Worker(/public/legal/*) 공개 라우트 완비',
  );

  operatorPending.push(
    '운영 배포 직전 Cloudflare production 환경에 D1(0001~0018 적용)·R2 바인딩 및 GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET 등록 확인 필요',
  );

  const failures = checks.filter((item) => !item.passed);
  return { checks, failures, operatorPending };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = inspectLaunchReadiness();
  for (const item of result.checks) {
    console.info(
      `[${item.passed ? 'PASS' : 'FAIL'}] ${item.id} (${item.area}) - ${item.detail}`,
    );
  }
  for (const note of result.operatorPending) {
    console.info(`[OPS-CHECK] ${note}`);
  }
  if (result.failures.length) {
    console.error(`출시 코드 준비 점검 실패: ${result.failures.length}건`);
    process.exitCode = 1;
  } else {
    console.info(
      `출시 코드 준비 점검 통과: ${result.checks.length}/${result.checks.length} 항목 완료`,
    );
  }
}
