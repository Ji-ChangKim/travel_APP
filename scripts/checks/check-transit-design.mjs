import {
  mkdirSync,
  writeFileSync,
  existsSync,
  readdirSync,
  readFileSync,
} from 'node:fs';
import { join } from 'node:path';
import repositoryPaths from '../shared/repository-paths.cjs';
import {
  contrastRatio,
  flattenTokens,
  loadTransitDesignTokens,
  resolveTokenTree,
} from '../shared/transit-design-tokens.mjs';

const { repositoryPath } = repositoryPaths;
const { definition, resolved } = loadTransitDesignTokens();
const failures = [];
const checks = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

function contrast(mode, role, foreground, background, minimum) {
  const ratio = contrastRatio(foreground, background);
  checks.push({
    mode,
    role,
    foreground,
    background,
    ratio,
    minimum,
    passes: ratio >= minimum,
  });
  check(ratio >= minimum, `${mode} ${role}: ${ratio.toFixed(2)} < ${minimum}`);
}

check(
  definition.status === 'mvp-ui-integrated-db-held',
  'MVP UI 적용과 DB 구조 적용 보류 상태를 구분해야 합니다.',
);
check(definition.schemaVersion === 1, '지원하지 않는 토큰 스키마입니다.');

function inspectRuntimeNumbers(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) inspectRuntimeNumbers(path);
    else if (/\.tsx?$/.test(entry.name)) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(
        /numberToken\(\s*['"]([^'"]+)['"]/g,
      )) {
        const value = match[1]
          .split('.')
          .reduce((node, key) => node?.[key], resolved);
        check(
          typeof value === 'number',
          `${path}: 숫자 토큰이 아님 ${match[1]}`,
        );
      }
    }
  }
}

// 숫자 자리에서 그림자 객체 등을 참조하면 실제 앱을 열기 전에 실패시킨다.
inspectRuntimeNumbers(repositoryPath('apps/mobile/src'));
check(
  resolved.navigation.globalBottomTabs === true &&
    JSON.stringify(resolved.navigation.tabs) ===
      JSON.stringify(['내 여행', '장소 찾기', '계정']) &&
    resolved.navigation.visibleOn.length === 3 &&
    resolved.navigation.hiddenOn.includes('edit') &&
    resolved.component.gnb.minTarget >= 48,
  '신규 GNB는 내 여행·장소 찾기·계정 3개이며 편집 중에는 숨기고 48 조작 영역을 보장해야 합니다.',
);
check(
  resolved.primitive.dimension.touch >= 48,
  '공통 조작 영역은 48 이상이어야 합니다.',
);

for (const [name, value] of flattenTokens(resolved.primitive.space)) {
  check(
    Number.isFinite(value) && value >= 0 && value % 4 === 0,
    `4pt 간격 위반: ${name}`,
  );
}
const allowedUiSpacing = new Set([0, 8, 16, 24]);
for (const key of [
  'compactGutter',
  'regularGutter',
  'sectionGap',
  'itemGap',
  'controlGap',
]) {
  check(
    allowedUiSpacing.has(resolved.layout[key]),
    `8/16/24 여백 규격 위반: layout.${key}=${resolved.layout[key]}`,
  );
}
for (const [compName, compTokens] of Object.entries(resolved.component)) {
  for (const [propName, val] of Object.entries(compTokens)) {
    if (
      /^(padding|paddingX|paddingXCompact|paddingY|itemPadding|gap|actionGap)$/.test(
        propName,
      ) &&
      typeof val === 'number'
    ) {
      check(
        allowedUiSpacing.has(val),
        `8/16/24 여백 규격 위반: component.${compName}.${propName}=${val}`,
      );
    }
  }
}
for (const [name, style] of Object.entries(resolved.typography)) {
  check(
    [400, 700].includes(style.fontWeight),
    `확인한 글꼴 굵기만 사용: ${name}`,
  );
  check(
    style.fontSize >= 12 && style.lineHeight > style.fontSize,
    `글자 크기·행간 확인: ${name}`,
  );
}
for (const field of ['regularAsset', 'boldAsset', 'license']) {
  check(
    existsSync(repositoryPath(resolved.primitive.font[field])),
    `글꼴·라이선스 누락: ${field}`,
  );
}
for (const [path, value] of flattenTokens(definition.component)) {
  if (typeof value === 'string' && value.startsWith('#'))
    failures.push(`컴포넌트 원색 직접 지정: ${path}`);
}

for (const mode of ['light', 'dark']) {
  const google = resolved.component.googleSignIn[mode];
  contrast(
    mode,
    'Google button text',
    google.foreground,
    google.background,
    4.5,
  );
  contrast(mode, 'Google button boundary', google.border, google.background, 3);
  for (const [locale, asset] of Object.entries(
    resolved.component.googleSignIn.fontAssets,
  )) {
    check(existsSync(repositoryPath(asset)), `Google 글꼴 누락: ${locale}`);
  }
  const c = resolved.semantic[mode].color;
  for (const [surface, background] of Object.entries(c.surface)) {
    for (const name of ['primary', 'secondary', 'tertiary', 'link']) {
      contrast(mode, `text.${name}/${surface}`, c.text[name], background, 4.5);
    }
    contrast(mode, `control/${surface}`, c.border.control, background, 3);
    contrast(mode, `focus/${surface}`, c.border.focus, background, 3);
    contrast(mode, `route/${surface}`, c.route.line, background, 3);
  }
  for (const [name, fg, bg] of [
    ['primary', c.action.onPrimary, c.action.primary],
    ['primaryPressed', c.action.onPrimary, c.action.primaryPressed],
    ['secondary', c.action.onSecondary, c.action.secondary],
    ['secondaryPressed', c.action.onSecondary, c.action.secondaryPressed],
    ['quiet', c.action.onQuiet, c.action.quiet],
    ['quietPressed', c.action.onQuiet, c.action.quietPressed],
    ['disabled', c.action.onDisabled, c.action.disabled],
    ['danger', c.action.onDanger, c.action.danger],
    ['dangerPressed', c.action.onDanger, c.action.dangerPressed],
    ['selection', c.selection.foreground, c.selection.surface],
    ['marker', c.route.onMarker, c.route.marker],
    // 홈의 네이비 카드처럼 반전 표면 위 글자를 검사한다.
    ['inverse', c.inverse.foreground, c.inverse.surface],
  ])
    contrast(mode, name, fg, bg, 4.5);
  contrast(
    mode,
    'selection boundary',
    c.selection.border,
    c.selection.surface,
    3,
  );
  for (const [name, status] of Object.entries(c.status)) {
    contrast(mode, `status.${name}`, status.foreground, status.surface, 4.5);
    contrast(mode, `status boundary.${name}`, status.border, status.surface, 3);
  }
}

// 실제 파일을 바꾸지 않는 부정 사례로 누락·순환 참조 차단을 확인한다.
for (const invalid of [{ token: '{missing.value}' }, { token: '{token}' }]) {
  let rejected = false;
  try {
    resolveTokenTree(invalid);
  } catch {
    rejected = true;
  }
  check(rejected, '잘못된 토큰 참조를 차단하지 못했습니다.');
}

const output = repositoryPath('outputs/transit-design-system');
mkdirSync(output, { recursive: true });
writeFileSync(
  `${output}/token-validation.json`,
  `${JSON.stringify(
    {
      revision: definition.revision,
      checks,
      failures,
      scope:
        '불투명 토큰 조합·참조·간격·글꼴 자산 검사. 실제 지도·사진·합성 그림자·네이티브·보조기술 검증은 별도.',
    },
    null,
    2,
  )}\n`,
);
for (const failure of failures) process.stderr.write(`${failure}\n`);
process.stdout.write(
  `신규 토큰: 대비 ${checks.length}개, 오류 ${failures.length}개\n`,
);
if (failures.length) process.exitCode = 1;
