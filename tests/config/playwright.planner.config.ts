import { defineConfig } from '@playwright/test';
import {
  repositoryRoot,
  repositoryPath,
} from '../../scripts/shared/repository-paths.cjs';

const runId =
  process.env.TRIPPRINT_QA_RUN_ID ||
  new Date().toISOString().replace(/[:.]/g, '-');
if (!/^[0-9TZ-]+$/.test(runId)) throw new Error('Invalid QA run identifier');
// 재시작된 검사 작업자도 같은 산출물 폴더를 사용한다.
process.env.TRIPPRINT_QA_RUN_ID = runId;

// 기존 로컬 export/정적 서버 도구를 재사용하고 새 MVP 실제 화면만 검사한다.
export default defineConfig({
  testDir: repositoryPath('tests/web'),
  testMatch: 'planner.spec.ts',
  outputDir: repositoryPath(`outputs/header-planner/runs/${runId}`),
  workers: 1,
  timeout: 120000,
  expect: { timeout: 10000 },
  reporter: [
    ['list'],
    [
      'json',
      { outputFile: repositoryPath('outputs/header-planner/results.json') },
    ],
  ],
  use: {
    channel: 'chrome',
    locale: 'ko-KR',
    baseURL: 'http://127.0.0.1:8810',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    cwd: repositoryRoot,
    command: 'node scripts/qa/preview-trail.mjs',
    url: 'http://127.0.0.1:8810/login',
    timeout: 120000,
    reuseExistingServer: false,
    env: {
      TRIPPRINT_PREVIEW_DIR: 'apps/mobile/.release/planner-header-web',
      TRIPPRINT_PREVIEW_PORT: '8810',
    },
  },
});
