// 칩·필터·DAY 탭이 큰 버튼처럼 보이지 않도록 보이는 높이를 검사한다.
// 규칙 원문: docs/02. 디자인/00. 공통규격/디자인시스템.md ‘화면 공통 규칙’
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = path.join(root, 'apps/mobile/src');
const tokens = JSON.parse(
  readFileSync(
    path.join(root, 'docs/03. 개발/00. 구조설계/실행호환_디자인값.json'),
    'utf8',
  ),
);
const limit = tokens.control.small.visualHeight;
const chipStyle =
  /^\s*(\w*(?:chip|Chip)\w*|pill|dayTab|dayCard|methodBadge|flightAddButton):\s*\{([^}]*)\}/gm;
// 터치 영역 전용 스타일은 보이는 표면이 없어 48dp를 유지한다.
const touchOnly = new Set(['chipTouch']);

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(target);
    return /\.tsx?$/.test(entry.name) ? [target] : [];
  });
}

const violations = [];
for (const file of sourceFiles(source)) {
  for (const match of readFileSync(file, 'utf8').matchAll(chipStyle)) {
    const height = match[2].match(/minHeight:\s*(\d+)/);
    if (!height || touchOnly.has(match[1]) || Number(height[1]) <= limit)
      continue;
    violations.push(
      `${path.relative(source, file).replaceAll('\\', '/')} ${match[1]}: ${height[1]}`,
    );
  }
}

if (violations.length) {
  console.error(`칩 높이 규칙 위반 ${violations.length}건 (최대 ${limit}dp)`);
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}
console.log(`칩 높이 검사 통과: 최대 ${limit}dp`);
