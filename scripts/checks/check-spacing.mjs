// 앱 화면의 간격 값이 디자인 토큰의 간격 단계만 쓰는지 검사한다.
// 규칙 원문: docs/02. 디자인/00. 공통규격/디자인시스템.md ‘간격 규칙’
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
const scale = new Set([0, ...tokens.spacing]);
const largest = Math.max(...tokens.spacing);
const spacingProp =
  '(gap|rowGap|columnGap|padding|paddingHorizontal|paddingVertical|paddingTop|paddingBottom|paddingLeft|paddingRight|margin|marginHorizontal|marginVertical|marginTop|marginBottom|marginLeft|marginRight)';
const spacingKey = new RegExp(
  `\\b${spacingProp}:\\s*(\\d+(?:\\.\\d+)?)\\b`,
  'g',
);
const spacingTokenKey = new RegExp(
  `\\b${spacingProp}:\\s*(?:transitSpace\\[(\\d+)\\]|numberToken\\('primitive\\.space\\.(\\d+)'\\))`,
  'g',
);
const allowedSpaceIndices = new Set([0, 2, 4, 6]);

// 헤더·GNB는 별도 공통 규격을 따르고, 시작 모션은 측정한 좌표로 움직인다.
const excluded = ['components/navigation/', 'features/startup/'];

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(target);
    return /\.tsx?$/.test(entry.name) ? [target] : [];
  });
}

const violations = [];
let checked = 0;
for (const file of sourceFiles(source)) {
  const relative = path.relative(source, file).replaceAll('\\', '/');
  if (excluded.some((prefix) => relative.startsWith(prefix))) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const match of line.matchAll(spacingKey)) {
        const value = Number(match[2]);
        checked += 1;
        // 1 이하는 테두리 보정, 최대 단계를 넘는 값은 고정 하단 영역 예약이다.
        if (value <= 1 || value > largest || scale.has(value)) continue;
        violations.push(`${relative}:${index + 1} ${match[1]}: ${value}`);
      }
      for (const match of line.matchAll(spacingTokenKey)) {
        const spaceIndex = Number(match[2] ?? match[3]);
        checked += 1;
        if (allowedSpaceIndices.has(spaceIndex)) continue;
        violations.push(
          `${relative}:${index + 1} ${match[1]}: space.${spaceIndex}`,
        );
      }
    });
}

if (violations.length) {
  console.error(
    `간격 규칙 위반 ${violations.length}건 (허용 값: ${tokens.spacing.join(', ')})`,
  );
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}
console.log(`간격 규칙 검사: ${checked}개 값 통과`);
