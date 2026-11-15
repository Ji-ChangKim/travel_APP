import { defineConfig } from '@playwright/test';
import {
  repositoryRoot,
  repositoryPath,
} from '../../scripts/shared/repository-paths.cjs';

export default defineConfig({
  testDir: repositoryPath('tests/web'),
  testMatch: 'startup-motion.spec.ts',
  outputDir: repositoryPath('outputs/startup-motion-app/playwright'),
  workers: 1,
  timeout: 45000,
  use: {
    channel: 'chrome',
    // 앱이 기기 언어를 따르므로 한국어 문구 기준 검사는 한국어 브라우저로 실행한다.
    locale: 'ko-KR',
    baseURL: 'http://127.0.0.1:8872',
    viewport: { width: 390, height: 844 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    cwd: repositoryRoot,
    command: 'node scripts/qa/preview-trail.mjs',
    url: 'http://127.0.0.1:8872/welcome',
    reuseExistingServer: false,
    env: {
      TRIPPRINT_PREVIEW_DIR: 'apps/mobile/.release/startup-motion-web',
      TRIPPRINT_PREVIEW_PORT: '8872',
    },
  },
});
