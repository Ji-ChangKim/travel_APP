import { spawn } from 'node:child_process';

// 고정한 로컬 환경에서 공통 화면 규칙 검사를 한 단계씩 실행한다.
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      stdio: 'inherit',
      env: {
        ...process.env,
        TRIPPRINT_PREVIEW_NAME: 'screen-density-web',
        TRIPPRINT_PREVIEW_PORT: '8812',
      },
    });
    child.once('error', reject);
    child.once('exit', (code) => {
      return code === 0
        ? resolve()
        : reject(new Error(`화면 규칙 검사 실패: ${code}`));
    });
  });
}

await run(['scripts/qa/prepare-schedule-preview.mjs']);
await run([
  'node_modules/@playwright/test/cli.js',
  'test',
  '--config',
  'tests/config/playwright.screen-density.config.ts',
]);
