import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import repositoryPaths from '../shared/repository-paths.cjs';
import {
  flattenTokens,
  loadTransitDesignTokens,
} from '../shared/transit-design-tokens.mjs';

const { repositoryPath } = repositoryPaths;
const output = repositoryPath('outputs/puzzle-review');
mkdirSync(output, { recursive: true });
const dbPath = `${output}/review.sqlite`;
const fixturePath = repositoryPath(
  'tests/fixtures/puzzle-review-workspace.json',
);
const migrationsPath = repositoryPath('apps/api/migrations');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
const migrationFiles = readdirSync(migrationsPath)
  .filter((name) => name.endsWith('.sql'))
  .sort();
const schemaSources = migrationFiles.map((name) => ({
  name,
  sha256: hash(readFileSync(`${migrationsPath}/${name}`)),
}));
if (process.argv.includes('--create-review-db')) {
  if (existsSync(dbPath))
    throw new Error(
      '기존 검수 DB를 덮어쓰지 않습니다. 생성 옵션 없이 다시 실행하세요.',
    );
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys=ON;');
    for (const file of migrationFiles)
      db.exec(readFileSync(`${migrationsPath}/${file}`, 'utf8'));
    // 사용자가 선택한 별도 검수 환경에만 예약 데이터로 채운다. 인증 세션·공급자 연결은 만들지 않는다.
    db.prepare(
      'INSERT INTO user(id,name,email,createdAt,updatedAt) VALUES(?,?,?,?,?)',
    ).run(
      fixture.trip.ownerId,
      'UI 검수 소유자',
      'qa-puzzle@example.invalid',
      1795132800000,
      1795132800000,
    );
    db.prepare(
      'INSERT INTO trips(id,owner_id,version,snapshot,last_key) VALUES(?,?,?,?,?)',
    ).run(
      fixture.trip.id,
      fixture.trip.ownerId,
      fixture.trip.version,
      JSON.stringify(fixture),
      'puzzle-review-only',
    );
    db.prepare(
      'INSERT INTO trip_members(trip_id,user_id,role) VALUES(?,?,?)',
    ).run(fixture.trip.id, fixture.trip.ownerId, 'owner');
    db.prepare(
      'INSERT INTO posts(id,trip_id,author_id,published_at,snapshot) VALUES(?,?,?,?,?)',
    ).run(
      '10000000-0000-4000-8000-000000000009',
      fixture.trip.id,
      fixture.trip.ownerId,
      1795132800000,
      JSON.stringify(fixture),
    );
    const violations = db.prepare('PRAGMA foreign_key_check').all();
    if (violations.length) throw new Error('검수 DB 외래키 오류');
  } finally {
    db.close();
  }
  writeFileSync(
    `${output}/db-provenance.json`,
    `${JSON.stringify({ environment: 'isolated-local-sqlite-review', fixture: 'tests/fixtures/puzzle-review-workspace.json', fixtureSha256: hash(readFileSync(fixturePath)), schemaSources, source: '사용자 제공 목업의 이름·날짜를 검수용 입력으로 사용. 장소의 실재·주소·좌표·이동시간은 검증하지 않음.', excluded: '실제 계정·인증 세션·운영 DB·새 컬럼·마이그레이션 변경 없음' }, null, 2)}\n`,
  );
}
if (!existsSync(dbPath))
  throw new Error(
    '검수 DB가 없습니다. --create-review-db로 명시적으로 생성하세요.',
  );
const db = new DatabaseSync(dbPath, { readOnly: true });
let data;
try {
  const trips = db
    .prepare(
      'SELECT id,version,snapshot FROM trips WHERE owner_id=? ORDER BY id',
    )
    .all(fixture.trip.ownerId)
    .map((row) => JSON.parse(row.snapshot));
  const shared = db
    .prepare('SELECT snapshot FROM posts WHERE id=?')
    .get('10000000-0000-4000-8000-000000000009');
  data = {
    trips,
    shared: shared ? JSON.parse(shared.snapshot) : null,
    source:
      'review.sqlite / trips.snapshot · posts.snapshot / read-only SELECT',
  };
} finally {
  db.close();
}
writeFileSync(`${output}/db-export.json`, `${JSON.stringify(data, null, 2)}\n`);
const copy = JSON.parse(
  readFileSync(
    repositoryPath('docs/02. 디자인/00. 공통규격/mvp-screen-copy.json'),
    'utf8',
  ),
);
const keys = Object.keys(copy.ko).sort();
for (const locale of ['ko', 'ja', 'en']) {
  if (JSON.stringify(Object.keys(copy[locale]).sort()) !== JSON.stringify(keys))
    throw new Error(`번역 키 불일치: ${locale}`);
}
const icons = JSON.parse(
  readFileSync(
    repositoryPath(
      'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json',
    ),
    'utf8',
  ),
);
const { resolved: t } = loadTransitDesignTokens();
const vars = (theme) =>
  flattenTokens(t.semantic[theme].color)
    .filter(([, value]) => typeof value === 'string' && value.startsWith('#'))
    .map(([path, value]) => `--${path.replaceAll('.', '-')}:${value};`)
    .join('');
const spaces = Object.entries(t.primitive.space)
  .map(([key, value]) => `--s${key}:${value}px;`)
  .join('');
const type = Object.entries(t.typography)
  .map(
    ([key, value]) =>
      `.${key}{font-size:${value.fontSize / 16}rem;line-height:${value.lineHeight / 16}rem;font-weight:${value.fontWeight}}`,
  )
  .join('');

function mountReview(data, catalog, glyphs) {
  const root = document.documentElement;
  const app = document.querySelector('#screens');
  const state = {
    locale: 'ko',
    auth: 'guest',
    view: 'all',
    dataState: 'db',
    saveState: 'success',
    query: '',
    day: 0,
    draftTitle: '',
    importSelected: true,
    agreedRequired: false,
    fields: {},
  };
  const ids = [
    'launch',
    'login',
    'consent',
    'guest-note',
    'trips',
    'create',
    'search',
    'detail',
    'editor',
    'map',
    'transit',
    'save',
    'account',
    'import',
    'help',
    'policy',
    'shared',
    'region-select',
    'date-select',
    'day-conditions',
    'manual-place',
    'target-select',
    'visit-edit',
    'leave-confirm',
    'delete-trip',
    'delete-account',
    'save-conflict',
  ];
  const titleKeys = [
    'start',
    'login',
    'consentTitle',
    'guest',
    'trips',
    'create',
    'places',
    'detail',
    'editor',
    'map',
    'transit',
    'saveResult',
    'account',
    'import',
    'help',
    'policy',
    'share',
    'region',
    'dates',
    'conditions',
    'manual',
    'targetTrip',
    'visitEdit',
    'leaveTitle',
    'deleteTrip',
    'deleteAccount',
    'conflict',
  ];
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (char) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[char],
    );
  const icon = (name) => {
    const code = glyphs[`${name}-outline`];
    if (!code) throw new Error(`없는 아이콘: ${name}`);
    return `<span class="icon" aria-hidden="true">&#${code};</span>`;
  };
  const text = (key, n) =>
    escape(
      (
        catalog[state.locale][key] ??
        (() => {
          throw new Error(`번역 없음 ${key}`);
        })()
      ).replaceAll('{n}', String(n)),
    );
  const dbValue = (value) =>
    `<span class="db-value" lang="ko">${escape(value)}</span>`;
  const btn = (key, name = '', kind = '', disabled = false) =>
    `<button class="btn ${kind}" data-intent="${key}" ${disabled ? 'disabled' : ''}>${kind === 'google' ? '<img src="../../apps/mobile/assets/brand/tripprint-v1/Google_G.png" alt="">' : name ? icon(name) : ''}<span>${text(key)}</span></button>`;
  const header = (key, isRoot = false) =>
    `<header class="app-header ${isRoot ? 'root-header' : ''}">${isRoot ? '' : `<button class="icon-btn" aria-label="${text('back')}" data-intent="back">${icon('chevron-back')}</button>`}<h2>${text(key)}</h2></header>`;
  const feedback = (key, warning = true) =>
    `<div class="feedback ${warning ? 'warning' : 'info'}">${icon(warning ? 'alert-circle' : 'information-circle')}<p>${text(key)}</p></div>`;
  const footer = (content) => `<footer class="app-footer">${content}</footer>`;
  const nav = (key) =>
    `<nav class="gnb" aria-label="${text('navigation')}">${[
      ['trips', 'albums'],
      ['places', 'map'],
      ['account', 'person'],
    ]
      .map(
        ([id, name]) =>
          `<button ${key === id ? 'aria-current="page"' : ''} data-intent="${id}">${icon(name)}<span>${text(id)}</span></button>`,
      )
      .join('')}</nav>`;
  const copyNote = () =>
    `<p class="support muted">${text(state.auth === 'guest' ? 'guestNote' : 'cloudNote')}</p>`;
  const field = (key, value, isDb = false) =>
    `<div class="field"><span class="label-small">${text(key)}</span><div class="input-display">${isDb ? dbValue(value) : value}</div></div>`;
  const statusbar = () =>
    `<div class="statusbar" aria-hidden="true"><span>9:41</span><span>${icon('cellular')}${icon('wifi')}${icon('battery-full')}</span></div>`;
  const defaultEmpty = (key, name = 'albums') =>
    `<div class="empty">${icon(name)}<h3 class="title">${text(key)}</h3></div>`;

  function render() {
    root.lang = state.locale;
    const c = catalog[state.locale];
    const workspace = state.dataState === 'db' ? data.trips[0] : null;
    const trip = workspace?.trip;
    const day = workspace?.days[state.day] ?? workspace?.days[0];
    const places =
      workspace?.itinerary.filter((place) => place.dayId === day?.id) ?? [];
    const selected = workspace?.itinerary[0];
    const fmt = (date) =>
      new Intl.DateTimeFormat(state.locale, {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).format(new Date(`${date}T12:00:00Z`));
    const dateRange = trip
      ? `${fmt(trip.startDate)} — ${fmt(trip.endDate)}`
      : '';
    const tripTitle = () =>
      trip
        ? `<h3 class="title">${dbValue(trip.title)}</h3>`
        : defaultEmpty('noTrips');
    const switcher = (map = false) =>
      `<div class="view-switch">${btn('days', 'list', map ? 'quiet' : 'selected')}${btn('map', 'map', map ? 'selected' : 'quiet')}</div>`;
    const dayTabs = () =>
      `<div class="day-tabs">${(workspace?.days ?? []).map((item, index) => `<button data-day="${index}" class="day ${index === state.day ? 'selected' : ''}" aria-pressed="${index === state.day}">${text('dayLabel', item.dayNumber)}</button>`).join('')}</div>`;
    const placeRow = (place, index, actions = true) =>
      `<article class="place-row"><span class="number">${index + 1}</span><div><h3 class="item">${dbValue(place.title)}</h3><p class="support muted">${place.address ? dbValue(place.address) : text('noAddress')}</p><p class="support muted">${text('stay')} · ${place.durationMinutes == null ? text('notSet') : text('minutes', place.durationMinutes)}</p></div>${actions ? `<button class="icon-btn" aria-label="${text('detail')} ${escape(place.title)}" data-intent="detail">${icon('chevron-forward')}</button>` : ''}</article>`;
    const list = (actions = true) =>
      places.length
        ? `<div class="place-list">${places.map((place, index) => placeRow(place, index, actions)).join('')}</div>`
        : defaultEmpty('emptyDay', 'location');
    const tripCard = () =>
      trip
        ? `<article class="trip-card"><div class="trip-art" aria-hidden="true">${icon('trail-sign')}${icon('walk')}</div><div class="trip-card-body"><div class="meta"><span>${text('dayCount', workspace.days.length)}</span><span>${icon('lock-closed')} ${text('private')}</span></div>${tripTitle()}<p class="support muted db-value">${escape(dateRange)}</p><p class="support muted">${dbValue(trip.country)} · ${dbValue(trip.city)} · ${text('placeCount', workspace.itinerary.length)}</p>${btn('viewTrip', 'arrow-forward', 'quiet')}</div></article>`
        : defaultEmpty('noTrips');
    const saveKey = state.auth === 'guest' ? 'saveLocal' : 'saveCloud';
    const saveTitle =
      state.saveState === 'success'
        ? state.auth === 'guest'
          ? 'savedLocal'
          : 'savedCloud'
        : state.saveState === 'unknown'
          ? 'unknown'
          : 'failedSave';
    const shared = state.dataState === 'db' ? data.shared : null;
    const bodies = {
      launch: `<div class="app-body welcome"><img class="wordmark" alt="TripPrint" src="../../apps/mobile/assets/brand/tripprint-v1/tripprint-wordmark-en.png"><div class="eyebrow">TRIPPRINT · ASIA</div><h2 class="display">${text('tagline')}</h2><p class="body muted">${text('intro')}</p><div class="route-art" aria-hidden="true">${icon('train')}<span></span>${icon('walk')}<span></span>${icon('flag')}</div></div>${footer(btn('start', 'arrow-forward'))}`,
      login: `${header('login')}<div class="app-body"><div class="account-art">${icon('person-circle')}</div><h3 class="display">${text('welcome')}</h3><p class="body muted">${text('loginCopy')}</p><div class="policy-links">${btn('terms', 'document-text', 'quiet')}${btn('privacy', 'shield-checkmark', 'quiet')}</div></div>${footer(btn('google', '', 'google') + btn('guest', 'phone-portrait', 'secondary') + `<p class="support muted">${text('importNote')}</p>`)}`,
      consent: `${header('consentTitle')}<div class="app-body"><h3 class="title">${text('consentTitle')}</h3><div class="consent-list"><label class="check-row"><input id="required-consent" type="checkbox" ${state.agreedRequired ? 'checked' : ''}><span>${text('allAgree')}</span></label>${btn('terms', 'chevron-forward', 'quiet')}${btn('privacy', 'chevron-forward', 'quiet')}</div>${feedback('legalUnavailable')}<p class="support muted">${text('legalRetry')}</p></div>${footer(btn('agreeRequired', '', '', true))}`,
      'guest-note': `${header('guest')}<div class="app-body"><div class="account-art">${icon('phone-portrait')}</div><h3 class="title">${text('guestStorage')}</h3><p class="body">${text('guestNote')}</p>${feedback('importNote', false)}</div>${footer(btn('guest', 'arrow-forward'))}`,
      trips: `${header('trips', true)}<div class="app-body">${btn('create', 'add')}${tripCard()}${copyNote()}</div>${nav('trips')}`,
      create: `${header('create')}<div class="app-body"><h3 class="title">${text('create')}</h3><label class="field"><span class="label-small">${text('title')}</span><input id="draft-title" value="${escape(state.draftTitle)}" placeholder="${text('inputTitle')}" maxlength="40"></label>${field('region', text('chooseRegion'))}${field('dates', text('chooseDates'))}${feedback('importNote', false)}</div>${footer(btn('continue', 'arrow-forward', '', true))}`,
      search: `${header('places', true)}<div class="app-body"><label class="search"><span class="sr-only">${text('places')}</span>${icon('search')}<input id="place-query" value="${escape(state.query)}" placeholder="${text('searchHint')}"></label><div class="meta"><h3 class="section">${text('savedPlaces')}</h3><span class="support muted">${text('placeCount', (workspace?.itinerary ?? []).filter((p) => p.title.includes(state.query)).length)}</span></div><div id="search-results">${
        state.dataState === 'error'
          ? feedback('queryFailed')
          : (workspace?.itinerary ?? [])
              .filter((p) => p.title.includes(state.query))
              .map((p, i) => placeRow(p, i))
              .join('') || defaultEmpty('noPlaces', 'search')
      }</div>${btn('manual', 'create', 'secondary')}</div>${nav('places')}`,
      detail: `${header('detail')}<div class="app-body"><div class="account-art">${icon('location')}</div>${selected ? `<h3 class="title">${dbValue(selected.title)}</h3>${field('region', `${trip.country} · ${trip.city}`, true)}${field('placeInfo', selected.address ? dbValue(selected.address) : text('noAddress'))}${field('stay', selected.durationMinutes == null ? text('notSet') : text('minutes', selected.durationMinutes))}${feedback('missingLocation')}` : defaultEmpty('noPlaces', 'location')}</div>${footer(btn('addPlace', 'add', '', !selected))}`,
      editor: `${header('editor')}<div class="app-body">${tripTitle()}<span class="support muted">${text('draft')}</span>${switcher()}${dayTabs()}${btn('conditions', 'options', 'quiet')}${list()}${feedback('unverified')}${btn('addPlace', 'add', 'secondary')}</div>${footer(btn(saveKey, 'save', '', !trip))}`,
      map: `${header('map')}<div class="app-body">${tripTitle()}${switcher(true)}${dayTabs()}<div class="map-empty"><div class="map-grid" aria-hidden="true"></div>${icon('map')}<h3 class="section">${text('mapUnavailable')}</h3><p class="support muted">${text('positionCopy')}</p></div>${feedback('missingLocation')}${list()}</div>${footer(btn(saveKey, 'save', '', !trip))}`,
      transit: `${header('transit')}<div class="app-body"><h3 class="title">${text('outbound')}</h3>${places[0] ? `<div class="transit-pair"><strong class="item">${dbValue(places[0].title)}</strong>${icon('arrow-down')}<strong class="item">${dbValue(places[1]?.title ?? places[0].title)}</strong></div>` : defaultEmpty('noPlaces', 'train')}${feedback('unverified')}${field('source', text('sourceMissing'))}<p class="support muted">${text('confirmSource')}</p>${field('walking', text('notSet'))}${field('return', text('unknownTime'))}</div>${footer(btn('check', 'checkmark', '', true))}`,
      save: `${header('saveResult')}<div class="app-body"><div class="account-art ${state.saveState === 'success' ? 'success' : 'warning'}">${icon(state.saveState === 'success' ? 'checkmark-circle' : 'alert-circle')}</div><h3 class="title" id="save-message">${text(saveTitle)}</h3><p class="body muted">${text(state.saveState === 'success' ? 'savedCopy' : state.auth === 'guest' ? 'localSaveRecovery' : 'cloudSaveRecovery')}</p>${trip ? `<div class="summary">${tripTitle()}<p class="support muted">${text('placeCount', workspace.itinerary.length)}</p></div>` : ''}${copyNote()}${feedback('unverified')}</div>${footer(btn(state.saveState === 'success' ? 'trips' : state.saveState === 'unknown' ? 'checkSave' : 'retry', state.saveState === 'success' ? 'arrow-forward' : 'refresh') + btn('keepEditing', '', 'quiet'))}`,
      account: `${header('account', true)}<div class="app-body"><div class="account-panel"><div class="account-art">${icon(state.auth === 'guest' ? 'phone-portrait' : 'person-circle')}</div><div><h3 class="section">${text(state.auth === 'guest' ? 'guestStorage' : 'cloudStorage')}</h3><p class="support muted">${text('private')}</p></div></div>${copyNote()}${state.auth === 'guest' ? btn('google', '', 'google') : btn('import', 'download', 'secondary')}<p class="support muted">${text('optionalProfile')}</p><div class="row-list">${btn('language', 'language', 'quiet')}${btn('help', 'help-circle', 'quiet')}${btn('policy', 'document-text', 'quiet')}${state.auth === 'google' ? btn('logout', 'log-out', 'quiet') + btn('deleteAccount', 'trash', 'danger') : ''}</div></div>${nav('account')}`,
      import: `${header('import')}<div class="app-body"><h3 class="title">${text('import')}</h3><p class="body muted">${text('localImportCopy')}</p>${field('targetAccount', text('confirmTargetAccount'))}${trip ? `<label class="import-card"><input id="trip-import" type="checkbox" ${state.importSelected ? 'checked' : ''}><span class="item">${dbValue(trip.title)}</span></label><p class="support muted">${escape(dateRange)}</p>` : defaultEmpty('emptyImport')}${feedback(state.auth === 'guest' ? 'serverHelp' : 'confirmTargetAccount', false)}</div>${footer((state.auth === 'guest' ? btn('google', '', 'google') : '') + btn('importSelected', 'download', '', true))}`,
      help: `${header('help')}<div class="app-body"><h3 class="title">${text('help')}</h3><p class="body muted">${text('helpCopy')}</p><div class="row-list">${btn('helpOffline', 'wifi', 'quiet')}${btn('helpStorage', 'save', 'quiet')}${btn('helpLogin', 'person-circle', 'quiet')}</div>${feedback('guestNote', false)}</div>${footer(btn('contact', 'mail', 'secondary', true))}`,
      policy: `${header('policy')}<div class="app-body"><h3 class="title">${text('policy')}</h3><div class="policy-links">${btn('terms', 'document-text', 'quiet')}${btn('privacy', 'shield-checkmark', 'quiet')}</div>${feedback('legalUnavailable')}<p class="body muted">${text('legalRetry')}</p></div>${footer(btn('retry', 'refresh', 'secondary'))}`,
      shared: `${header('share')}<div class="app-body"><span class="badge">${icon('eye')} ${text('readOnly')}</span>${
        shared
          ? `<h3 class="title">${dbValue(shared.trip.title)}</h3><p class="body muted">${text('shareCopy')}</p>${shared.days
              .map(
                (d) =>
                  `<section class="shared-day"><h3 class="section">${text('dayLabel', d.dayNumber)}</h3>${
                    shared.itinerary
                      .filter((p) => p.dayId === d.id)
                      .map((p, i) => placeRow(p, i, false))
                      .join('') ||
                    `<p class="support muted">${text('emptyDay')}</p>`
                  }</section>`,
              )
              .join('')}`
          : defaultEmpty('deletedShare', 'link')
      }</div>`,
    };
    const draftInput = (key) =>
      `<label class="field"><span class="label-small">${text(key)}</span><input data-field="${key}" value="${escape(state.fields[key] ?? '')}" placeholder="${text(key)}"></label>`;
    Object.assign(bodies, {
      'region-select': `${header('region')}<div class="app-body"><h3 class="title">${text('region')}</h3>${defaultEmpty('noRegions', 'location')}${feedback('chooseRegion', false)}</div>${footer(btn('check', 'checkmark', '', true))}`,
      'date-select': `${header('dates')}<div class="app-body"><div class="view-switch">${btn('fixedDates', 'calendar', 'selected')}${btn('dateUnknown', '', 'quiet')}</div>${field('fromDate', trip ? escape(fmt(trip.startDate)) : text('notSet'))}${field('toDate', trip ? escape(fmt(trip.endDate)) : text('notSet'))}${field('dayCountLabel', workspace ? text('dayCount', workspace.days.length) : text('notSet'))}<p class="support muted">${text('dateChangeHelp')}</p></div>${footer(btn('check', 'checkmark', '', true))}`,
      'day-conditions': `${header('conditions')}<div class="app-body">${dayTabs()}${field('departure', text('notSet'))}${field('departureTime', text('notSet'))}${field('return', text('notSet'))}${field('returnTime', text('notSet'))}<div class="view-switch">${btn('roundTrip', '', 'quiet')}${btn('oneWay', '', 'quiet')}</div>${field('walking', text('notSet'))}${feedback('unverified')}</div>${footer(btn('check', 'checkmark', '', true))}`,
      'manual-place': `${header('manual')}<div class="app-body">${draftInput('placeName')}${draftInput('address')}${field('region', text('chooseRegion'))}${feedback('missingLocation', false)}</div>${footer(btn('addPlace', 'add', '', true))}`,
      'target-select': `${header('targetTrip')}<div class="app-body">${trip ? `<div class="summary">${tripTitle()}${dayTabs()}<p class="support muted">${text('chooseDay')}</p></div>` : defaultEmpty('noTrips')}${feedback('draftHelp', false)}</div>${footer(btn('add', 'add', '', !trip))}`,
      'visit-edit': `${header('visitEdit')}<div class="app-body">${selected ? `<h3 class="title">${dbValue(selected.title)}</h3>${field('stay', selected.durationMinutes == null ? text('notSet') : text('minutes', selected.durationMinutes))}` : defaultEmpty('noPlaces')}${draftInput('memo')}${dayTabs()}<div class="view-switch">${btn('moveUp', 'arrow-up', 'quiet')}${btn('moveDown', 'arrow-down', 'quiet')}</div>${btn('removeVisit', 'remove-circle', 'secondary')}${feedback('draftHelp', false)}</div>${footer(btn('check', 'checkmark', '', !selected))}`,
      'leave-confirm': `${header('leaveTitle')}<div class="app-body"><div class="summary"><h3 class="title">${text('leaveTitle')}</h3><p class="body muted">${text('leaveCopy')}</p>${btn('keepEditing', '', 'secondary')}${btn('discard', '', 'quiet')}${btn(saveKey, 'save')}</div></div>`,
      'delete-trip': `${header('deleteTrip')}<div class="app-body">${tripTitle()}${feedback('deleteNotice')}<p class="body muted">${text(state.auth === 'guest' ? 'localDeleteCopy' : 'cloudDeleteCopy')}</p></div>${footer(btn('deleteTrip', 'trash', 'danger', !trip) + btn('cancel', '', 'quiet'))}`,
      'delete-account': `${header('deleteAccount')}<div class="app-body">${state.auth === 'guest' ? feedback('serverHelp', false) : `${field('targetAccount', text('confirmTargetAccount'))}${feedback('deleteNotice')}<p class="body muted">${text('deletePending')}</p>`}</div>${footer(state.auth === 'guest' ? btn('google', '', 'google') : btn('deleteAccount', 'trash', 'danger', true))}`,
      'save-conflict': `${header(state.auth === 'guest' ? 'saveResult' : 'conflict')}<div class="app-body">${state.auth === 'guest' ? `<h3 class="title">${text('guestStorage')}</h3><p class="body muted">${text('guestNote')}</p>` : `<h3 class="title">${text('conflict')}</h3><p class="body muted">${text('conflictCopy')}</p><div class="summary"><h3 class="section">${text('lastKnown')}</h3>${tripTitle()}</div>${feedback('latestUnknown', false)}`}</div>${footer((state.auth === 'google' ? btn('reload', 'refresh', 'secondary') : '') + btn('keepEditing', '', 'quiet'))}`,
    });
    if (state.dataState === 'error') {
      for (const id of [
        'trips',
        'search',
        'detail',
        'editor',
        'map',
        'transit',
        'import',
        'shared',
        'date-select',
        'target-select',
        'visit-edit',
        'delete-trip',
        'save-conflict',
      ]) {
        const key = titleKeys[ids.indexOf(id)];
        bodies[id] =
          `${header(key, ['trips', 'search'].includes(id))}<div class="app-body">${feedback('loadFailed')}${btn('retry', 'refresh', 'secondary')}</div>${id === 'trips' ? nav('trips') : id === 'search' ? nav('places') : ''}`;
      }
    }
    app.innerHTML = ids
      .map(
        (id, index) =>
          `<section class="screen-card" data-screen="${id}" ${state.view !== 'all' && state.view !== id ? 'hidden' : ''}><div class="caption"><span>${String(index + 1).padStart(2, '0')}</span><h2>${escape(c[titleKeys[index]])}</h2></div><div class="phone">${statusbar()}${bodies[id]}<div class="home-safe" aria-hidden="true"><span></span></div></div></section>`,
      )
      .join('');
    document.querySelector('#view').innerHTML =
      `<option value="all">전체 화면</option>${ids.map((id, index) => `<option value="${id}" ${state.view === id ? 'selected' : ''}>${String(index + 1).padStart(2, '0')} ${escape(c[titleKeys[index]])}</option>`).join('')}`;
    app.querySelectorAll('[data-intent]').forEach((button) =>
      button.addEventListener('click', () => {
        document.querySelector('#intent').textContent =
          `시안의 행동: ${c[button.dataset.intent]} · 실제 인증·기기 저장·서버 이전은 실행하지 않습니다.`;
      }),
    );
    app.querySelectorAll('[data-day]').forEach((button) =>
      button.addEventListener('click', () => {
        state.day = Number(button.dataset.day);
        render();
      }),
    );
    app.querySelector('#draft-title')?.addEventListener('input', (event) => {
      state.draftTitle = event.target.value;
    });
    app.querySelector('#place-query')?.addEventListener('input', (event) => {
      state.query = event.target.value;
      const target = document.querySelector('#search-results');
      target.innerHTML =
        (workspace?.itinerary ?? [])
          .filter((p) => p.title.includes(state.query))
          .map((p, i) => placeRow(p, i))
          .join('') || defaultEmpty('noPlaces', 'search');
    });
    app
      .querySelector('#required-consent')
      ?.addEventListener('change', (event) => {
        state.agreedRequired = event.target.checked;
      });
    app.querySelector('#trip-import')?.addEventListener('change', (event) => {
      state.importSelected = event.target.checked;
    });
    app.querySelectorAll('[data-field]').forEach((input) =>
      input.addEventListener('input', (event) => {
        state.fields[input.dataset.field] = event.target.value;
      }),
    );
    document.querySelector('#count').textContent =
      `${ids.length}개 화면 · ${state.locale === 'ja' ? 'JP' : state.locale === 'en' ? 'EN' : 'KR'} · ${data.trips.length}개 검수 DB 여행`;
  }
  for (const [id, key] of [
    ['locale', 'locale'],
    ['auth', 'auth'],
    ['view', 'view'],
    ['data-state', 'dataState'],
    ['save-state', 'saveState'],
  ]) {
    document.querySelector(`#${id}`).addEventListener('change', (event) => {
      state[key] = event.target.value;
      render();
    });
  }
  document.querySelector('#theme').addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  });
  document.querySelector('#scale').addEventListener('change', (event) => {
    root.style.setProperty('--scale', event.target.value);
    root.dataset.large = String(Number(event.target.value) > 1);
  });
  window.reviewState = state;
  render();
}

const serialize = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const html = `<!doctype html><html lang="ko" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TripPrint · Puzzle UI KR JP EN</title><style>
@font-face{font-family:TransitPretendard;src:url('../../${t.primitive.font.regularAsset}');font-weight:400;font-display:swap}@font-face{font-family:TransitPretendard;src:url('../../${t.primitive.font.boldAsset}');font-weight:700;font-display:swap}@font-face{font-family:TransitIcons;src:url('../../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf')}
:root{${vars('light')}${spaces}--scale:1;font-size:calc(16px * var(--scale));color-scheme:light}:root[data-theme=dark]{${vars('dark')}color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:var(--surface-muted);color:var(--text-primary);font-family:TransitPretendard,'Yu Gothic UI',Meiryo,system-ui,sans-serif}h1,h2,h3,p{margin:0}button,input,select{font:inherit;color:inherit}button{cursor:pointer}button:disabled{cursor:default;background:var(--action-disabled)!important;color:var(--action-onDisabled)!important}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--border-focus);outline-offset:2px}h2,h3,p,span{overflow-wrap:anywhere}button span,button div{min-width:0}button{word-break:normal;overflow-wrap:anywhere}strong{font-weight:700}input{min-width:0} ${type}
.review{max-width:1280px;margin:auto;padding:32px 24px 24px;font-size:14px;line-height:22px}.review h1{font-size:32px;line-height:40px;margin-bottom:16px}.review>p{max-width:900px;color:var(--text-secondary)}.controls{display:flex;align-items:end;gap:12px;flex-wrap:wrap;padding:16px;margin-block:24px 12px;background:var(--surface-default);border:1px solid var(--border-subtle);border-radius:16px}.controls label{display:flex;flex-direction:column;gap:4px}.controls select,.controls button{font-size:14px;min-width:48px;min-height:48px;border:1px solid var(--border-control);border-radius:8px;padding:12px;background:var(--surface-default);max-width:100%}#intent{min-height:44px}#count{margin-top:12px;color:var(--text-link);font-weight:700}.screens{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px 24px;max-width:1280px;margin:auto;padding:0 24px 48px}.screen-card{min-width:0}.caption{display:flex;align-items:start;gap:12px;margin-bottom:16px;font-size:14px;line-height:22px}.caption>span{display:grid;place-items:center;width:40px;height:40px;flex-shrink:0;border-radius:12px;background:var(--action-secondary);color:var(--action-onSecondary);font-weight:700}.caption h2{font-size:18px;line-height:26px}.phone{container-type:inline-size;--gutter:20px;display:flex;flex-direction:column;min-height:820px;border:1px solid var(--border-subtle);border-radius:24px;overflow:clip;background:var(--surface-canvas)}.statusbar{display:flex;align-items:center;justify-content:space-between;min-height:40px;padding:8px var(--gutter);font-size:12px;line-height:18px;font-weight:700}.statusbar>span:last-child{display:flex;gap:4px}.statusbar .icon{font-size:16px}.icon{font-family:TransitIcons!important;font-size:24px;font-weight:400;line-height:1;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}.app-header{display:flex;align-items:center;gap:8px;min-height:56px;padding:8px var(--gutter);border-bottom:1px solid var(--border-subtle)}.app-header h2{font-size:1.25rem;line-height:1.75rem;min-width:0}.root-header{min-height:56px}.icon-btn{border:0;background:transparent;display:inline-flex;align-items:center;justify-content:center;min-width:48px;min-height:48px;padding:12px;border-radius:12px}.app-body{padding:24px var(--gutter);display:flex;flex-direction:column;gap:16px}.app-footer{display:flex;flex-direction:column;gap:12px;padding:16px var(--gutter) 8px;margin-top:auto}.btn{min-width:48px;min-height:48px;border:1px solid transparent;border-radius:12px;padding:12px 16px;display:flex;align-items:center;justify-content:center;gap:8px;background:var(--action-primary);color:var(--action-onPrimary);font-size:1rem;line-height:1.5rem;font-weight:700;text-align:center}.btn.google>img{width:20px;height:20px;flex-shrink:0}.btn.secondary,.btn.google{border-color:var(--border-control);background:var(--surface-default);color:var(--text-primary)}.btn.quiet{background:var(--action-quiet);color:var(--action-onQuiet)}.btn.selected{background:var(--selection-surface);color:var(--selection-foreground);border-color:var(--selection-border)}.btn.danger{background:var(--status-error-surface);color:var(--status-error-foreground)}.muted{color:var(--text-secondary)}.label-small{font-size:.875rem;line-height:1.25rem;font-weight:700}.eyebrow{font-size:.875rem;line-height:1.25rem;font-weight:700;color:var(--text-link)}.welcome{padding-top:32px;gap:24px}.wordmark{width:152px;height:auto;margin-bottom:32px}[data-theme=dark] .wordmark{background:var(--action-secondary);padding:8px;border-radius:8px}.route-art{display:flex;align-items:center;justify-content:space-between;gap:8px;border-radius:24px;padding:32px 16px;background:var(--selection-surface);color:var(--selection-foreground);margin-block:24px}.route-art .icon{font-size:40px}.route-art>span:not(.icon){height:2px;flex:1;background:var(--selection-border)}.account-art{display:flex;align-items:center;justify-content:center;width:80px;height:80px;flex-shrink:0;border-radius:24px;background:var(--selection-surface);color:var(--selection-foreground)}.account-art .icon{font-size:48px}.policy-links,.row-list{display:flex;flex-direction:column;gap:12px}.field{display:flex;flex-direction:column;gap:8px}.input-display,.field input,.search{display:flex;align-items:center;gap:8px;min-height:52px;padding:12px 16px;border:1px solid var(--border-control);background:var(--surface-default);border-radius:12px;font-size:1rem;line-height:1.5rem}.field input{width:100%}.search input{min-height:48px;border:0;outline:none;background:transparent;flex:1;min-width:0;width:100%;font-size:1rem;line-height:1.5rem}.search{padding-left:12px}.view-switch{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:12px;background:var(--surface-muted)}.view-switch .btn{padding:12px 8px;font-size:.875rem;line-height:1.25rem}.day-tabs{display:flex;gap:8px;flex-wrap:wrap}.day,.day-display{min-width:48px;min-height:48px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface-default);padding:12px;font-size:.875rem;line-height:1.25rem;font-weight:700}.day.selected{border-color:var(--selection-border);color:var(--selection-foreground);background:var(--selection-surface)}.trip-card{overflow:hidden;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface-default)}.trip-art{display:flex;align-items:center;justify-content:space-between;padding:32px;background:var(--selection-surface);color:var(--selection-foreground);min-height:140px}.trip-art .icon{font-size:64px}.trip-card-body{display:flex;flex-direction:column;gap:12px;padding:20px}.meta{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:.875rem;line-height:1.25rem;color:var(--text-secondary)}.meta>span{display:flex;align-items:center;gap:4px}.meta .icon{font-size:16px}.shared-day{display:flex;flex-direction:column;gap:16px}.place-list{display:flex;flex-direction:column;gap:12px}.place-row{display:grid;grid-template-columns:32px minmax(0,1fr) 48px;align-items:center;gap:8px;padding:16px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface-default)}.place-row>div{min-width:0}.place-row p{margin-top:4px}.place-row:not(:has(button)){grid-template-columns:32px minmax(0,1fr)}.number{display:grid;place-items:center;width:32px;height:32px;flex-shrink:0;background:var(--route-marker);color:var(--route-onMarker);border-radius:999px;font-size:.875rem;line-height:1.25rem;font-weight:700}.feedback{display:flex;align-items:flex-start;gap:12px;padding:16px;border-radius:12px;font-size:.875rem;line-height:1.375rem}.feedback>.icon{font-size:24px}.warning{background:var(--status-warning-surface);color:var(--status-warning-foreground)}.info{background:var(--status-info-surface);color:var(--status-info-foreground)}.success{background:var(--status-success-surface);color:var(--status-success-foreground)}.gnb{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:8px var(--gutter);background:var(--surface-default);border-top:1px solid var(--border-subtle);margin-top:auto;min-height:64px}.gnb button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px 4px;min-width:48px;min-height:48px;border:0;border-radius:12px;background:transparent;color:var(--text-secondary);font-size:.875rem;line-height:1.25rem}.gnb [aria-current=page]{background:var(--selection-surface);color:var(--selection-foreground);font-weight:700}.account-panel{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.map-empty{position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:center;gap:16px;min-height:280px;border-radius:16px;padding:24px;background:var(--surface-muted);overflow:hidden}.map-empty>.icon{font-size:48px;align-self:flex-start;color:var(--text-secondary)}.map-grid{position:absolute;inset:0;z-index:-1;opacity:.2;background:repeating-linear-gradient(0deg,transparent 0,transparent 44px,var(--border-control) 44px,var(--border-control) 45px),repeating-linear-gradient(90deg,transparent 0,transparent 44px,var(--border-control) 44px,var(--border-control) 45px)}.transit-pair{display:flex;flex-direction:column;gap:12px;padding:20px;background:var(--surface-default);border:1px solid var(--border-subtle);border-radius:16px}.transit-pair .icon{align-self:flex-start;color:var(--text-secondary)}.summary{display:flex;flex-direction:column;gap:12px;padding:20px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface-default)}.empty{display:flex;flex-direction:column;align-items:flex-start;gap:16px;padding:32px 0}.empty>.icon{font-size:48px;color:var(--text-secondary)}.badge{display:flex;gap:8px;align-items:center;align-self:flex-start;padding:8px 12px;font-size:.875rem;line-height:1.25rem;font-weight:700;background:var(--selection-surface);color:var(--selection-foreground);border-radius:8px}.check-row,.import-card{display:flex;align-items:center;gap:12px;min-height:48px;padding:16px;border:1px solid var(--border-control);border-radius:12px;background:var(--surface-default);font-size:1rem;line-height:1.5rem}.check-row input,.import-card input{width:24px;height:24px;flex-shrink:0;accent-color:var(--action-primary)}.consent-list{display:flex;flex-direction:column;gap:12px}.home-safe{padding:12px 16px;display:flex;justify-content:center}.home-safe>span{width:96px;height:4px;border-radius:999px;background:var(--text-primary)}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}[hidden]{display:none!important}
@font-face{font-family:ReviewGoogle;src:url('../../${t.component.googleSignIn.fontAssets.en}');font-weight:500}@font-face{font-family:ReviewGoogleKR;src:url('../../${t.component.googleSignIn.fontAssets.ko}');font-weight:500}@font-face{font-family:ReviewGoogleJP;src:url('../../${t.component.googleSignIn.fontAssets.ja}');font-weight:500}
.btn.google{font-family:ReviewGoogle,system-ui,sans-serif;font-weight:${t.component.googleSignIn.fontWeight};font-size:${t.component.googleSignIn.fontSize / 16}rem;line-height:${t.component.googleSignIn.lineHeight / 16}rem;gap:${t.component.googleSignIn.gap}px;padding-inline:${t.component.googleSignIn.paddingX}px;background:${t.component.googleSignIn.light.background};color:${t.component.googleSignIn.light.foreground};border-color:${t.component.googleSignIn.light.border}}html[lang=ko] .btn.google{font-family:ReviewGoogleKR,ReviewGoogle,sans-serif}html[lang=ja] .btn.google{font-family:ReviewGoogleJP,ReviewGoogle,sans-serif}[data-theme=dark] .btn.google{background:${t.component.googleSignIn.dark.background};color:${t.component.googleSignIn.dark.foreground};border-color:${t.component.googleSignIn.dark.border}}
html[data-large=true] .app-header{flex-wrap:wrap}html[data-large=true] .app-header h2{flex-basis:100%}html[data-large=true] .place-row{grid-template-columns:32px minmax(0,1fr)}html[data-large=true] .place-row>.icon-btn{grid-column:2;justify-self:end}html[data-large=true] .gnb{padding-inline:8px}html[data-single=true] .screens{display:block;max-width:438px}.screen-card:has(~.screen-card:not([hidden])){margin-bottom:0}@container(max-width:359px){.app-header,.app-body,.app-footer,.gnb,.statusbar{--gutter:16px}.place-row{padding:12px;grid-template-columns:32px minmax(0,1fr)}.place-row>.icon-btn{grid-column:2;justify-self:end}}@media(max-width:1000px){.screens{grid-template-columns:repeat(2,minmax(0,1fr));max-width:880px}}@media(max-width:660px){.screens{grid-template-columns:1fr;max-width:438px;padding-inline:12px}.review{padding:24px 16px}.review h1{font-size:28px;line-height:36px}.controls{padding:12px}.controls label{max-width:100%}}
</style></head><body><header class="review"><h1>Puzzle 목업을 새 디자인으로</h1><p>채팅에서 정한 TripPrint Transit ${t.revision} 기준. KR·JP·EN, Google·게스트, 기기 SQLite→Google 선택 이전을 고려한 27개 화면 시안입니다. 실제 앱·로그인·기기 저장·이전 기능은 실행하지 않습니다.</p><p>서비스 값은 운영과 분리한 review.sqlite의 SELECT 결과입니다. 사용자 목업의 이름·날짜를 검수 전용으로 넣었으며 장소의 실재·주소·좌표·거리·이동시간은 검증하지 않았습니다. 값이 없는 정보는 생성하지 않습니다. 원문 제목·장소명은 언어를 바꿔도 유지합니다.</p><div class="controls"><label>언어<select id="locale"><option value="ko">KR</option><option value="ja">JP</option><option value="en">EN</option></select></label><label>보기<select id="view"></select></label><label>보관 모드<select id="auth"><option value="guest">게스트 · 기기 SQLite 설계</option><option value="google">Google · 계정 보관 설계</option></select></label><label>데이터 상태<select id="data-state"><option value="db">검수 DB 조회본</option><option value="empty">빈 상태 시안</option><option value="error">조회 오류 시안</option></select></label><label>저장 결과<select id="save-state"><option value="success">저장 후 표시</option><option value="unknown">결과 미확인</option><option value="failure">실패</option></select></label><label>글자<select id="scale"><option value="1">100%</option><option value="1.3">130%</option><option value="2">200%</option></select></label><button id="theme">라이트 / 다크</button></div><p id="count"></p><p id="intent" role="status">화면 안의 행동은 설명만 보여 줍니다. 법적 안내 원문·문의처·지원 지역이 미확정인 행동은 비활성 상태로 구분했습니다.</p></header><main id="screens" class="screens"></main><script>(${mountReview.toString()})(${serialize(data)},${serialize(copy)},${serialize(icons)});document.querySelector('#view').addEventListener('change',event=>{document.documentElement.dataset.single=String(event.target.value!=='all')});</script></body></html>`;
writeFileSync(`${output}/index.html`, html);
writeFileSync(
  `${output}/build-metadata.json`,
  `${JSON.stringify({ revision: t.revision, locales: ['ko', 'ja', 'en'], screenCount: 27, translationKeys: keys.length, dbSource: data.source, dbHash: hash(readFileSync(dbPath)), copyHash: hash(readFileSync(repositoryPath('docs/02. 디자인/00. 공통규격/mvp-screen-copy.json'))), schemaChanges: false }, null, 2)}\n`,
);
process.stdout.write(
  `Puzzle UI: 27화면 × KR/JP/EN · 검수 DB 여행 ${data.trips.length}개 · ${output}/index.html\n`,
);
