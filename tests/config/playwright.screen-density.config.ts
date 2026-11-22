import {
  repositoryRoot,
  repositoryPath,
} from '../../scripts/shared/repository-paths.cjs';
import { defineConfig } from '@playwright/test';
import scheduleConfig from './playwright.schedule.config';

// 공통 화면 규칙 검사는 다른 검사의 번들과 포트를 덮어쓰지 않는다.
export default defineConfig({
  ...scheduleConfig,
  testMatch: 'screen-density.spec.ts',
  timeout: 180000,
  outputDir: repositoryPath('outputs/screen-density/playwright'),
  use: {
    ...scheduleConfig.use,
    baseURL: 'http://127.0.0.1:8812',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  webServer: {
    cwd: repositoryRoot,
    command: 'node scripts/qa/preview-trail.mjs',
    url: 'http://127.0.0.1:8812/login',
    reuseExistingServer: false,
    env: {
      TRIPPRINT_PREVIEW_DIR: 'apps/mobile/.release/screen-density-web',
      TRIPPRINT_PREVIEW_PORT: '8812',
    },
  },
});
