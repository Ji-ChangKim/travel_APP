import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { relative } from 'node:path';
import repositoryPaths from '../shared/repository-paths.cjs';
import {
  flattenTokens,
  loadTransitDesignTokens,
} from '../shared/transit-design-tokens.mjs';

const { repositoryPath } = repositoryPaths;
const { resolved: t } = loadTransitDesignTokens();
const output = repositoryPath('outputs/transit-design-system');
mkdirSync(output, { recursive: true });
const glyphs = JSON.parse(
  readFileSync(
    repositoryPath(
      'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json',
    ),
    'utf8',
  ),
);
const photoCredit = JSON.parse(
  readFileSync(
    repositoryPath('apps/mobile/assets/destinations/credits.json'),
    'utf8',
  ),
).tokyo;

function asset(path) {
  return relative(output, repositoryPath(path)).replaceAll('\\', '/');
}
function icon(name) {
  if (!glyphs[name]) throw new Error(`아이콘 이름 확인: ${name}`);
  return `<span class="icon" aria-hidden="true">&#${glyphs[name]};</span>`;
}
function colorVariables(theme) {
  const colors = t.semantic[theme].color;
  const elevation = t.primitive.elevation.panel;
  const rgb = colors.shadow
    .slice(1)
    .match(/../g)
    .map((part) => parseInt(part, 16))
    .join(',');
  return (
    flattenTokens(colors)
      .filter(([, value]) => typeof value === 'string')
      .map(([name, value]) => `--c-${name.replaceAll('.', '-')}:${value};`)
      .join('') +
    `--sheet-shadow:${elevation.x}px ${elevation.y}px ${elevation.blur}px rgba(${rgb},${elevation.opacity});--scrim:rgba(${rgb},${colors.scrim.opacity});`
  );
}
function dimensionalVariables() {
  return [
    `--dialog-max-width:${t.component.dialog.maxWidth}px;`,
    `--font-bold:${t.primitive.font.bold};`,
    ...Object.entries(t.primitive.space).map(
      ([name, value]) => `--s${name}:${value}px;`,
    ),
    ...Object.entries(t.primitive.radius).map(
      ([name, value]) => `--r-${name}:${value}px;`,
    ),
    ...Object.entries(t.primitive.dimension).map(
      ([name, value]) => `--d-${name}:${value}px;`,
    ),
    ...Object.entries(t.primitive.border).map(
      ([name, value]) => `--b-${name}:${value}px;`,
    ),
    ...Object.entries(t.typography).flatMap(([name, value]) => [
      `--t-${name}-size:${value.fontSize / 16}rem;`,
      `--t-${name}-line:${value.lineHeight / value.fontSize};`,
      `--t-${name}-weight:${value.fontWeight};`,
    ]),
  ].join('');
}
function swatch(name, hex, token) {
  return `<div class="swatch"><div class="swatch-color" style="background:${hex}"></div><strong>${name}</strong><span>${hex}</span><code>${token}</code></div>`;
}
function status(kind, label, symbol) {
  return `<span class="status ${kind}">${icon(symbol)}${label}</span>`;
}

const css = `
@font-face{font-family:TransitPretendard;src:url('${asset(t.primitive.font.regularAsset)}');font-weight:400;font-display:swap}
@font-face{font-family:TransitPretendard;src:url('${asset(t.primitive.font.boldAsset)}');font-weight:${t.primitive.font.bold};font-display:swap}
@font-face{font-family:TransitIcons;src:url('${asset('node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf')}');font-display:block}
:root{${dimensionalVariables()}${colorVariables('light')}--motion:${t.primitive.motion.feedback}ms;--ease:${t.primitive.motion.easing}}
:root[data-theme=dark]{${colorVariables('dark')}color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}html{font-size:${t.typography.body.fontSize}px}body{margin:0;background:var(--c-surface-canvas);color:var(--c-text-primary);font-family:TransitPretendard,system-ui,sans-serif;font-size:var(--t-body-size);line-height:var(--t-body-line)}
button,input,select,textarea{font:inherit}button{cursor:pointer}button:disabled{cursor:default}button,a,input,select,textarea{touch-action:manipulation}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:var(--b-focus) solid var(--c-border-focus);outline-offset:var(--b-focusOffset)}
h1,h2,h3,p{margin:0}h1{font-size:var(--t-display-size);line-height:var(--t-display-line);font-weight:var(--t-display-weight)}h2{font-size:var(--t-title-size);line-height:var(--t-title-line)}h3{font-size:var(--t-section-size);line-height:var(--t-section-line)}
strong{font-weight:var(--font-bold)}button,input,select,textarea,h1,h2,h3,p,span,code{overflow-wrap:anywhere;word-break:keep-all}code{font:inherit;font-size:var(--t-caption-size);color:var(--c-text-secondary)}a{color:var(--c-text-link)}
.board{max-width:1120px;margin:auto;padding:var(--s8) var(--s5) var(--s16)}.masthead{display:flex;justify-content:space-between;gap:var(--s4);align-items:center;flex-wrap:wrap;padding-bottom:var(--s6);border-bottom:var(--b-hairline) solid var(--c-border-subtle)}
.eyebrow{font-size:var(--t-caption-size);line-height:var(--t-caption-line);letter-spacing:.08em;font-weight:var(--font-bold);color:var(--c-text-secondary)}.muted{color:var(--c-text-secondary);font-size:var(--t-support-size);line-height:var(--t-support-line)}.hero{display:grid;grid-template-columns:1.2fr 1fr;gap:var(--s10);padding:var(--s12) 0}.hero h1{margin:var(--s3) 0 var(--s4)}.hero-note{border-left:var(--b-selected) solid var(--c-route-line);padding-left:var(--s5);align-self:end}.hero-note p+p{margin-top:var(--s3)}
.controls,.row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s2)}.controls label{font-size:var(--t-support-size)}.section{margin-top:var(--s12)}.section-head{display:flex;justify-content:space-between;align-items:end;gap:var(--s4);margin-bottom:var(--s5);flex-wrap:wrap}.columns{display:grid;grid-template-columns:1fr 1fr;gap:var(--s6);align-items:start}.stack{display:grid;gap:var(--s4);min-width:0}.panel{padding:var(--s6);border-radius:var(--r-card);background:var(--c-surface-default);border:var(--b-hairline) solid var(--c-border-subtle);min-width:0}.panel h3{margin-bottom:var(--s4)}
.palette{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:var(--s3)}.swatch{display:grid;grid-template-columns:minmax(0,1fr);overflow-wrap:anywhere;gap:var(--s1);min-width:0;font-size:var(--t-support-size)}.swatch-color{height:64px;border-radius:var(--r-small);border:var(--b-hairline) solid var(--c-border-subtle)}.swatch span{color:var(--c-text-secondary)}
.type-list{display:grid;gap:var(--s4)}.type-row{display:grid;grid-template-columns:120px 1fr;gap:var(--s4);align-items:baseline}.type-meta{font-size:var(--t-caption-size);color:var(--c-text-secondary)}
.btn{min-height:var(--d-control);min-width:var(--d-touch);display:inline-flex;align-items:center;justify-content:center;gap:var(--s2);padding:var(--s3) var(--s4);border:var(--b-hairline) solid transparent;border-radius:var(--r-control);font-size:var(--t-label-size);line-height:var(--t-label-line);font-weight:var(--font-bold);transition:background var(--motion) var(--ease),color var(--motion) var(--ease);text-align:center}
.primary{background:var(--c-action-primary);color:var(--c-action-onPrimary)}.primary:active,.primary.is-pressed{background:var(--c-action-primaryPressed)}.secondary{background:var(--c-action-secondary);color:var(--c-action-onSecondary)}.secondary:active,.secondary.is-pressed{background:var(--c-action-secondaryPressed)}.quiet{background:var(--c-action-quiet);color:var(--c-action-onQuiet)}.quiet:active{background:var(--c-action-quietPressed)}.text-btn{background:transparent;color:var(--c-text-link)}.btn:disabled:not(.loading){background:var(--c-action-disabled);color:var(--c-action-onDisabled)}.danger{background:var(--c-action-danger);color:var(--c-action-onDanger)}.danger:active{background:var(--c-action-dangerPressed)}
.icon{font-family:TransitIcons;font-size:var(--d-icon);font-weight:400;line-height:1;flex-shrink:0;display:inline-block}.icon-button{padding:var(--s3);width:var(--d-touch);min-height:var(--d-touch)}.icon-button .icon{font-size:var(--d-iconLarge)}.field{display:grid;gap:var(--s2);min-width:0}.field>label{font-size:var(--t-labelSmall-size);line-height:var(--t-labelSmall-line);font-weight:var(--font-bold)}.input,select{min-height:var(--d-input);padding:var(--s3) var(--s4);background:var(--c-surface-default);color:var(--c-text-primary);border:var(--b-hairline) solid var(--c-border-control);border-radius:var(--r-control);min-width:0;max-width:100%;width:100%}.controls select{width:auto}.input::placeholder{color:var(--c-text-tertiary)}.input.invalid{border-color:var(--c-status-error-foreground);border-width:var(--b-selected)}.error-text{color:var(--c-status-error-foreground);font-size:var(--t-support-size)}
.chip{min-height:var(--d-touch);min-width:var(--d-touch);border:0;background:transparent;padding:var(--s2) 0;display:inline-flex;align-items:center;color:var(--c-text-secondary)}.chip>span{display:inline-flex;align-items:center;justify-content:center;gap:var(--s1);min-height:var(--d-chipVisual);padding:var(--s1) var(--s3);border:var(--b-selected) solid var(--c-border-control);border-radius:var(--r-pill);font-size:var(--t-labelSmall-size);line-height:var(--t-labelSmall-line);font-weight:var(--font-bold)}.chip[aria-pressed=true]>span{background:var(--c-selection-surface);color:var(--c-selection-foreground);border-color:var(--c-selection-border);border-width:var(--b-selected)}
.status{display:inline-flex;align-items:center;gap:var(--s1);border-radius:var(--r-small);padding:var(--s1) var(--s2);font-size:var(--t-labelSmall-size);line-height:var(--t-labelSmall-line);font-weight:var(--font-bold)}.status .icon{font-size:var(--d-iconSmall)}.status.info{background:var(--c-status-info-surface);color:var(--c-status-info-foreground)}.status.warning{background:var(--c-status-warning-surface);color:var(--c-status-warning-foreground)}.status.error{background:var(--c-status-error-surface);color:var(--c-status-error-foreground)}.status.success{background:var(--c-status-success-surface);color:var(--c-status-success-foreground)}
.place-card{overflow:hidden;background:var(--c-surface-default);border:var(--b-hairline) solid var(--c-border-subtle);border-radius:var(--r-card)}.place-photo{display:block;width:100%;aspect-ratio:${t.primitive.ratio.place};object-fit:cover;background:var(--c-surface-muted)}.place-content{display:grid;gap:var(--s3);padding:var(--s4)}.place-title{font-size:var(--t-item-size);line-height:var(--t-item-line);font-weight:var(--font-bold)}.place-meta{color:var(--c-text-secondary);font-size:var(--t-support-size)}
.app-header{display:grid;grid-template-columns:var(--d-touch) minmax(0,1fr) auto;gap:var(--s2);align-items:center;min-height:var(--d-header);padding:var(--s2) var(--s5);background:var(--c-surface-default);border-bottom:var(--b-hairline) solid var(--c-border-subtle)}.app-title{font-size:var(--t-section-size);line-height:var(--t-section-line);font-weight:var(--font-bold)}.specimen{border:var(--b-hairline) solid var(--c-border-subtle);border-radius:var(--r-card);overflow:hidden;background:var(--c-surface-default);min-width:0}.specimen-body{padding:var(--s5);display:grid;gap:var(--s5)}
.switch{display:flex;gap:var(--s1);padding:var(--s1);background:var(--c-surface-muted);border-radius:var(--r-control)}.switch .btn{flex:1;border-width:var(--b-selected);padding:var(--s2) var(--s3);font-size:var(--t-labelSmall-size);line-height:var(--t-labelSmall-line)}.switch .btn[aria-pressed=true]{background:var(--c-selection-surface);color:var(--c-selection-foreground);border-color:var(--c-selection-border)}.switch .btn[aria-pressed=false]{background:transparent;color:var(--c-text-secondary)}
.timeline{display:grid;gap:var(--s3)}.timeline-item{display:grid;grid-template-columns:var(--d-touch) 1fr;gap:var(--s3);min-width:0}.time{font-size:var(--t-labelSmall-size);font-weight:var(--font-bold);font-variant-numeric:tabular-nums;padding-top:var(--s4)}.visit{background:var(--c-surface-muted);padding:var(--s4);border-radius:var(--r-card);display:grid;gap:var(--s2);min-width:0}.transit{margin-left:calc(var(--d-touch) + var(--s3));border-left:var(--b-selected) dashed var(--c-route-unverified);padding:var(--s3);display:grid;gap:var(--s2);font-size:var(--t-support-size);line-height:var(--t-support-line)}.timeline-title{font-weight:var(--font-bold);font-size:var(--t-item-size);line-height:var(--t-item-line)}
.marker-stage{background:var(--c-surface-muted);padding:var(--s5);border-radius:var(--r-card);display:grid;gap:var(--s5)}.marker-row{display:flex;flex-wrap:wrap;gap:var(--s4);align-items:center}.marker{min-width:var(--d-touch);min-height:var(--d-touch);display:inline-grid;place-items:center;border:0;background:transparent;padding:0}.marker>span{width:var(--d-marker);height:var(--d-marker);display:grid;place-items:center;background:var(--c-route-marker);color:var(--c-route-onMarker);border-radius:var(--r-pill);border:var(--b-selected) solid var(--c-route-halo);font-weight:var(--font-bold);font-size:var(--t-labelSmall-size)}.marker[aria-pressed=true]>span{width:var(--d-markerSelected);height:var(--d-markerSelected);outline:var(--b-selected) solid var(--c-selection-border);outline-offset:var(--b-focusOffset)}.marker-text{font-size:var(--t-support-size);color:var(--c-text-secondary)}
.feedback{padding:var(--s4);background:var(--c-surface-muted);border-radius:var(--r-control);display:grid;gap:var(--s3)}.feedback p{font-size:var(--t-support-size);line-height:var(--t-support-line)}.feedback.warning{background:var(--c-status-warning-surface);color:var(--c-status-warning-foreground)}.feedback.error{background:var(--c-status-error-surface);color:var(--c-status-error-foreground)}.empty{padding:var(--s6) var(--s4);display:grid;gap:var(--s3);justify-items:start}.empty p{color:var(--c-text-secondary)}
.rules{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--s5)}.rule{border-top:var(--b-selected) solid var(--c-border-control);padding-top:var(--s3);display:grid;gap:var(--s2)}.ad-slot{padding:var(--s4);border:var(--b-hairline) dashed var(--c-border-control);text-align:center;color:var(--c-text-secondary);font-size:var(--t-caption-size)}.notice{margin-top:var(--s3);min-height:var(--d-control);padding:var(--s3) var(--s4);background:var(--c-selection-surface);color:var(--c-selection-foreground);border-radius:var(--r-control);font-size:var(--t-support-size)}
dialog{border:var(--b-hairline) solid var(--c-border-subtle);border-radius:var(--r-sheet);padding:var(--s6);background:var(--c-surface-raised);color:var(--c-text-primary);width:min(var(--dialog-max-width),calc(100% - var(--s8)));max-height:calc(100dvh - var(--s8));overflow:auto;box-shadow:var(--sheet-shadow)}dialog::backdrop{background:var(--scrim)}.dialog-content{display:grid;gap:var(--s4)}.dialog-heading{display:flex;align-items:start;gap:var(--s4);justify-content:space-between}.handle{width:var(--d-dragHandleWidth);height:var(--d-dragHandleHeight);background:var(--c-border-control);border-radius:var(--r-pill);margin:0 auto var(--s4)}
html[data-large-text=true] .timeline-item{grid-template-columns:1fr}html[data-large-text=true] .transit{margin-left:0}html[data-large-text=true] .dialog-heading{flex-wrap:wrap}html[data-large-text=true] .columns,html[data-large-text=true] .hero{grid-template-columns:1fr}html[data-large-text=true] .app-header{grid-template-columns:var(--d-touch) minmax(0,1fr)}html[data-large-text=true] .app-header .app-title{grid-column:1/-1;grid-row:2}html[data-large-text=true] .app-header .header-action{grid-column:2;grid-row:1;justify-self:end}
@media(max-width:740px){.columns,.hero{grid-template-columns:1fr}.hero{gap:var(--s6);padding:var(--s8) 0}.palette{grid-template-columns:repeat(3,minmax(0,1fr))}.rules{grid-template-columns:1fr}.type-row{grid-template-columns:1fr;gap:var(--s1)}.panel{padding:var(--s4)}}
@media(max-width:359px){.board{padding-left:var(--s4);padding-right:var(--s4)}.app-header{padding:var(--s2) var(--s4);grid-template-columns:var(--d-touch) minmax(0,1fr)}.app-header>.header-action{grid-column:2;justify-self:start}.palette{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
@media print{.controls{display:none}.board{max-width:none}.panel,.specimen,.place-card{break-inside:avoid}}
`;

const typeRows = Object.entries(t.typography)
  .map(
    ([name, style]) =>
      `<div class="type-row"><span class="type-meta">${name} · ${style.fontSize}/${style.lineHeight} · ${style.fontWeight}</span><span style="font-size:var(--t-${name}-size);line-height:var(--t-${name}-line);font-weight:var(--t-${name}-weight)">걷는 속도로, 나의 여행</span></div>`,
  )
  .join('');
const html = `<!doctype html><html lang="ko" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TripPrint · 새로운 디자인 시스템</title><style>${css}</style></head><body>
<main class="board">
<header class="masthead"><div><p class="eyebrow">TRIPPRINT / DESIGN SYSTEM 01</p><p class="muted">신규 MVP 공통 UI 적용 · DB 구조 검토 대기</p></div><div class="controls" aria-label="보드 보기 설정"><button class="btn quiet" type="button" id="theme-toggle" aria-pressed="false">다크 모드</button><label for="text-scale">글자 크기</label><select id="text-scale"><option value="1">100%</option><option value="1.3">130%</option><option value="2">200%</option></select></div></header>
<section class="hero"><div><p class="eyebrow">이동은 선명하게, 화면은 차분하게.</p><h1>가고 싶은 곳을,<br>나의 하루 일정으로.</h1><p class="muted">한국어권 20·30대 · 아시아 · 대중교통과 도보</p></div><div class="hero-note"><p><strong>깊은 초록 · 살구 · 중립색</strong></p><p class="muted">사진과 이동 정보가 먼저 보입니다. 색상은 행동과 상태를 구분할 때만 씁니다.</p><p class="muted">아래 장소·시간·저장·광고는 구성 예시입니다. 실제 운행 자료나 서버 응답이 아닙니다.</p></div></section>
<section class="section" id="foundation"><div class="section-head"><h2>01. Foundation</h2><p class="muted">원시값 → 의미 → 컴포넌트</p></div><div class="palette">${swatch('Route Green', t.primitive.color.teal['600'], 'primitive.color.teal.600')}${swatch('Apricot', t.primitive.color.apricot['200'], 'primitive.color.apricot.200')}${swatch('Canvas', t.primitive.color.neutral['50'], 'primitive.color.neutral.50')}${swatch('Ink', t.primitive.color.neutral['950'], 'primitive.color.neutral.950')}${swatch('Warning', t.primitive.color.amber.light, 'primitive.color.amber.light')}${swatch('Information', t.primitive.color.blue.light, 'primitive.color.blue.light')}</div>
<div class="columns section"><div class="panel"><h3>Pretendard · 400 / 700</h3><div class="type-list">${typeRows}</div></div><div class="stack"><div class="panel"><h3>4pt 간격과 48 조작 영역</h3><p class="muted">4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 64</p><div class="row" style="margin-top:var(--s4)"><button class="btn primary" type="button" data-demo>48 높이 버튼</button><button class="btn quiet icon-button" type="button" aria-label="예시 장소 추가" data-demo>${icon('add-outline')}</button></div><p class="muted" style="margin-top:var(--s3)">모서리: 작은 요소 8 / 컨트롤 12 / 카드 16 / 시트 24</p></div><div class="panel"><h3>의미는 색상과 글자로</h3><div class="row">${status('success', '저장 완료 예시', 'checkmark-circle-outline')}${status('warning', '재확인 필요', 'alert-circle-outline')}${status('error', '다시 시도', 'close-circle-outline')}${status('info', '출처 확인', 'information-circle-outline')}</div><p class="muted" style="margin-top:var(--s3)">정보 출처 확인과 저장 완료, 실제 운행 가능 여부는 서로 다릅니다.</p></div></div></div></section>
<section class="section" id="components"><div class="section-head"><h2>02. Components</h2><p class="muted">기본 · 누름 · 선택 · 비활성 · 로딩 · 오류</p></div><div class="columns"><div class="stack"><div class="panel"><h3>행동과 입력</h3><div class="row"><button class="btn primary" type="button" data-demo>일정에 추가</button><button class="btn secondary" type="button" data-demo>다른 날로 이동</button><button class="btn text-btn" type="button" data-demo>나중에 정하기</button></div><div class="row" style="margin-top:var(--s3)"><button class="btn primary is-pressed" type="button" data-demo>누름 예시</button><button class="btn" type="button" disabled>비활성</button><button class="btn primary loading" type="button" disabled aria-busy="true">${icon('sync-outline')}저장 중</button><button class="btn danger" type="button" data-demo>여행 삭제</button></div><div class="stack" style="margin-top:var(--s5)"><div class="field"><label for="destination">장소 또는 주소</label><input id="destination" class="input" placeholder="가고 싶은 장소를 찾아보세요"><span class="muted">검색 입력 모양 예시 · 실제 검색을 실행하지 않습니다.</span></div><div class="field"><label for="return-time">돌아올 시각</label><input id="return-time" class="input invalid" aria-invalid="true" aria-describedby="time-error" value="25:70"><span id="time-error" class="error-text">시와 분을 확인해 주세요. 예: 18:30</span></div></div><div class="row" style="margin-top:var(--s4)" aria-label="DAY 선택 예시"><button class="chip" type="button" data-chip-group="day" aria-pressed="true"><span>DAY 1</span></button><button class="chip" type="button" data-chip-group="day" aria-pressed="false"><span>DAY 2</span></button><button class="chip" type="button" aria-pressed="false"><span>${icon('walk-outline')}걷기 조건</span></button></div></div>
<article class="place-card"><img class="place-photo" src="${asset('apps/mobile/assets/destinations/tokyo.jpg')}" alt="도시 거리 사진. 장소 카드 이미지 비율 예시."><div class="place-content"><p class="eyebrow">PLACE CARD / 구성 예시</p><p class="place-title">골목을 따라 만나는 작은 미술관과 강변 산책로</p><p class="place-meta">관광 · 장소와 주소는 선택 후 확인</p><p class="muted">사진 비율 예시: ${photoCredit.author} / <a href="${photoCredit.sourceUrl}">원본</a> / <a href="${photoCredit.licenseUrl}">${photoCredit.license}</a> · 화면에 맞춰 자름</p>${status('warning', '위치 확인 필요', 'location-outline')}<button class="btn primary" type="button" id="place-add" aria-pressed="false">${icon('add-outline')}후보에 추가</button></div></article></div>
<div class="stack"><div class="specimen"><div class="app-header"><button class="btn quiet icon-button" type="button" aria-label="예시 뒤로가기" data-demo>${icon('arrow-back-outline')}</button><span class="app-title">도시와 소도시를 잇는 느긋한 여행</span><button class="btn text-btn header-action" type="button" data-demo>저장</button></div><div class="specimen-body"><div><p class="eyebrow">TIMELINE / 구조 예시</p><p class="muted">DAY 1 · 날짜 미정 · 운행편 미확인</p></div><div class="switch" aria-label="여행 보기 방식"><button class="btn" type="button" aria-pressed="true" data-view="schedule">${icon('list-outline')}일정</button><button class="btn" type="button" aria-pressed="false" data-view="map">${icon('map-outline')}지도</button></div><div id="schedule-view" class="timeline"><div class="timeline-item"><span class="time">09:00</span><div class="visit"><span class="timeline-title">출발 거점</span><p class="muted">희망 출발 시각 · 예시</p></div></div><div class="transit">${status('warning', '이동 정보 미확인', 'bus-outline')}<span>대중교통 · 배차와 환승 대기 확인 필요</span></div><div class="timeline-item"><span class="time">미정</span><div class="visit"><span class="timeline-title">작은 미술관</span><p class="muted">체류 60분 · 사용자 입력 예시</p></div></div><div class="transit"><span>${icon('walk-outline')}도보 12분 · 사용자 입력 예시</span><span class="muted">현지 날짜를 정한 뒤 다시 확인해 주세요.</span></div></div><div id="map-view" hidden><div class="marker-stage"><p class="eyebrow">MAP MARKERS / 실제 지도 아님</p><div class="marker-row"><button class="marker" type="button" aria-label="1번 출발 거점 선택" aria-pressed="true"><span>1</span></button><button class="marker" type="button" aria-label="2번 미술관 선택" aria-pressed="false"><span>2</span></button><button class="marker" type="button" aria-label="숙소 마커 선택" aria-pressed="false"><span>${icon('bed-outline')}</span></button></div><p class="marker-text">번호·아이콘·선택 테두리로 구분합니다.</p><button class="btn quiet" id="sheet-open" type="button">${icon('chevron-up-outline')}장소 요약 보기</button></div></div><div class="feedback warning"><strong>서버 저장 결과 미확인</strong><p>저장 상태 예시입니다. 실제 저장 요청은 보내지 않았습니다.</p><button class="btn text-btn" type="button" data-demo>저장 상태 다시 확인</button></div></div></div><div class="ad-slot">광고 영역 예시 · 실제 광고 없음 · 핵심 행동과 분리</div></div></div><div id="demo-notice" class="notice" role="status" aria-live="polite">버튼·선택·보기 전환·시트의 동작을 확인할 수 있습니다.</div></section>
<section class="section" id="patterns"><div class="section-head"><h2>03. Patterns</h2><p class="muted">빈 상태와 오류를 다른 상황으로</p></div><div class="columns"><div class="panel empty"><p class="eyebrow">EMPTY / 첫 여행 없음</p><h3>어디로 떠나시나요?</h3><p>여행할 지역을 고르고 첫 일정을 만들어 보세요.</p><button class="btn primary" type="button" data-demo>새 여행 만들기</button></div><div class="stack"><div class="feedback warning"><strong>${icon('cloud-offline-outline')}연결이 끊겼어요</strong><p>마지막으로 저장한 일정을 볼 수 있어요. 연결되면 변경 내용을 다시 저장해 주세요.</p></div><div class="feedback error"><strong>장소를 불러오지 못했어요</strong><p>잠시 후 다시 시도하거나 장소를 직접 입력해 주세요.</p><div class="row"><button class="btn quiet" type="button" data-demo>다시 시도</button><button class="btn text-btn" type="button" data-demo>직접 입력</button></div></div></div></div><div class="rules section"><div class="rule"><strong>긴 이름은 읽을 수 있게</strong><p class="muted">상세·선택 장소명과 출발 시각·오류 행동은 말줄임하지 않습니다.</p></div><div class="rule"><strong>사진은 정보를 보조</strong><p class="muted">장소 3:2 · 여행 16:9 · 썸네일 1:1. 사진이 없어도 장소명과 행동은 유지합니다.</p></div><div class="rule"><strong>손과 글자 크기에 맞게</strong><p class="muted">조작 영역 48 이상. 큰 글꼴에서는 높이를 늘리고 가로 구성을 세로로 바꿉니다.</p></div></div></section>
</main><dialog id="place-sheet" aria-labelledby="sheet-title"><div class="handle" aria-hidden="true"></div><div class="dialog-content"><div class="dialog-heading"><div><p class="eyebrow">BOTTOM SHEET / 동작 예시</p><h2 id="sheet-title">작은 미술관</h2></div><button class="btn quiet icon-button" type="button" id="sheet-close" aria-label="장소 요약 닫기">${icon('close-outline')}</button></div><p>관광 · 체류 60분은 사용자 입력 예시입니다.</p>${status('warning', '이동 정보 미확인', 'alert-circle-outline')}<p class="muted">실제 네이티브 시트의 드래그·안전 영역·화면 읽기 동작은 앱 이관 후 검수해야 합니다.</p><button class="btn primary" type="button" id="sheet-done">일정으로 돌아가기</button></div></dialog>
<script>
const root=document.documentElement;
const themeButton=document.getElementById('theme-toggle');
themeButton.addEventListener('click',()=>{const dark=root.dataset.theme!=='dark';root.dataset.theme=dark?'dark':'light';themeButton.setAttribute('aria-pressed',String(dark));themeButton.textContent=dark?'라이트 모드':'다크 모드';});
document.getElementById('text-scale').addEventListener('change',event=>{root.style.fontSize=(${t.typography.body.fontSize}*Number(event.target.value))+'px';root.dataset.largeText=String(Number(event.target.value)>=1.3);});
const notice=document.getElementById('demo-notice');
document.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>{notice.textContent='컴포넌트 동작 예시입니다. 실제 검색·저장·삭제는 실행하지 않습니다.';}));
document.querySelectorAll('.chip').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.chipGroup){document.querySelectorAll('[data-chip-group="day"]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));}else{button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));}}));
document.getElementById('place-add').addEventListener('click',event=>{const button=event.currentTarget;const selected=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(selected));button.textContent=selected?'후보에 추가됨 · 예시':'후보에 추가';});
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-view]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));document.getElementById('schedule-view').hidden=button.dataset.view!=='schedule';document.getElementById('map-view').hidden=button.dataset.view!=='map';}));
document.querySelectorAll('.marker').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.marker').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));}));
const sheet=document.getElementById('place-sheet');
document.getElementById('sheet-open').addEventListener('click',()=>sheet.showModal());
document.getElementById('sheet-close').addEventListener('click',()=>sheet.close());
document.getElementById('sheet-done').addEventListener('click',()=>sheet.close());
</script></body></html>`;
writeFileSync(`${output}/index.html`, html);
process.stdout.write(
  '신규 디자인 보드 생성: outputs/transit-design-system/index.html\n',
);
