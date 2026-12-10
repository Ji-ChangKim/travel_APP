import type { Hono } from 'hono';
import {
  getLegalDocument,
  normalizeLegalLocale,
  type LegalDocumentKind,
  type LegalLocale,
} from '@wherego/domain';
import type { ApiEnvironment } from '../../shared/types';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const NAV_LABELS: Record<LegalLocale, Record<LegalDocumentKind, string>> = {
  ko: {
    privacy: '개인정보 처리방침',
    terms: '서비스 이용약관',
    'account-deletion': '계정·데이터 삭제 안내',
  },
  en: {
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    'account-deletion': 'Account Deletion',
  },
  ja: {
    privacy: 'プライバシーポリシー',
    terms: 'サービス利用規約',
    'account-deletion': 'アカウント削除案内',
  },
};

// Google Play 스토어 크롤러 및 일반 웹 브라우저에서 로그인·JS 없이 즉시 열람 가능한 정적 HTML을 생성한다.
export function renderLegalHtml(
  kind: LegalDocumentKind,
  locale: LegalLocale,
): string {
  const doc = getLegalDocument(kind, locale);
  const nav = NAV_LABELS[doc.locale];
  const kinds: readonly LegalDocumentKind[] = [
    'privacy',
    'terms',
    'account-deletion',
  ];
  const locales: readonly { code: LegalLocale; label: string }[] = [
    { code: 'ko', label: '한국어' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: '日本語' },
  ];

  const navLinks = kinds
    .map((item) => {
      const active = item === doc.kind;
      return `<a class="tab${active ? ' active' : ''}" href="/public/legal/${item}?lang=${doc.locale}"${active ? ' aria-current="page"' : ''}>${escapeHtml(nav[item])}</a>`;
    })
    .join('');

  const langLinks = locales
    .map((item) => {
      const active = item.code === doc.locale;
      return `<a class="lang${active ? ' active' : ''}" href="/public/legal/${doc.kind}?lang=${item.code}">${escapeHtml(item.label)}</a>`;
    })
    .join('');

  const summaryItems = doc.summaryBullets
    .map((bullet) => `<li>${escapeHtml(bullet)}</li>`)
    .join('');

  const articleBlocks = doc.articles
    .map(
      (article) => `
      <section class="article" id="${escapeHtml(article.id)}">
        <h2>${escapeHtml(article.title)}</h2>
        <p>${escapeHtml(article.body).replaceAll('\n', '<br />')}</p>
      </section>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(doc.locale)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="index, follow" />
  <title>${escapeHtml(doc.title)} · TripPrint</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #F5F7F8;
      color: #123247;
      font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Malgun Gothic', sans-serif;
      line-height: 1.65;
      word-break: keep-all;
      overflow-wrap: break-word;
    }
    header {
      background: #FFFFFF;
      border-bottom: 1px solid #E2E6EA;
      padding: 16px 20px;
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
    }
    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      color: #123247;
      text-decoration: none;
    }
    .langs {
      display: flex;
      gap: 8px;
    }
    .lang {
      font-size: 13px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid #E2E6EA;
      color: #5A6672;
      text-decoration: none;
      font-weight: 600;
    }
    .lang.active {
      background: #FFF1EE;
      border-color: #AE2A22;
      color: #AE2A22;
    }
    nav.tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }
    .tab {
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      padding: 8px 14px;
      border-radius: 12px;
      background: #EEF1F3;
      border: 1px solid #E2E6EA;
      color: #5A6672;
      text-decoration: none;
      font-size: 14px;
      font-weight: 700;
    }
    .tab.active {
      background: #FFF1EE;
      border: 2px solid #AE2A22;
      color: #AE2A22;
    }
    main {
      padding: 28px 20px 56px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 28px;
      line-height: 1.3;
    }
    .sub {
      margin: 0 0 12px;
      color: #5A6672;
      font-size: 15px;
    }
    .meta {
      display: inline-block;
      font-size: 13px;
      font-weight: 700;
      color: #17633D;
      background: #EBF6EF;
      padding: 4px 10px;
      border-radius: 8px;
      margin-bottom: 20px;
    }
    .summary {
      background: #FFFFFF;
      border: 1px solid #E2E6EA;
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 20px;
    }
    .summary h2 {
      margin: 0 0 10px;
      font-size: 17px;
    }
    .summary ul {
      margin: 0;
      padding-left: 20px;
    }
    .summary li {
      margin-bottom: 8px;
      font-size: 15px;
    }
    .article {
      background: #FFFFFF;
      border: 1px solid #E2E6EA;
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 12px;
    }
    .article h2 {
      margin: 0 0 8px;
      font-size: 17px;
      color: #123247;
    }
    .article p {
      margin: 0;
      font-size: 15px;
      color: #3E4A56;
    }
    footer {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid #E2E6EA;
      font-size: 13px;
      color: #5A6672;
    }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <div class="top">
        <span class="brand">TripPrint</span>
        <div class="langs" aria-label="Language">${langLinks}</div>
      </div>
      <nav class="tabs" aria-label="Legal documents">${navLinks}</nav>
    </div>
  </header>
  <main>
    <div class="wrap">
      <h1>${escapeHtml(doc.title)}</h1>
      <p class="sub">${escapeHtml(doc.subtitle)}</p>
      <div class="meta">${escapeHtml(doc.effectiveLabel)} · v${escapeHtml(doc.version)}</div>
      <section class="summary">
        <h2>${escapeHtml(doc.summaryTitle)}</h2>
        <ul>${summaryItems}</ul>
      </section>
      ${articleBlocks}
      <footer>TripPrint · Policy Version ${escapeHtml(doc.version)} (${escapeHtml(doc.effectiveDate)})</footer>
    </div>
  </main>
</body>
</html>`;
}

export function registerLegalRoutes(
  app: Hono<ApiEnvironment>,
): Hono<ApiEnvironment> {
  const kinds: readonly LegalDocumentKind[] = [
    'privacy',
    'terms',
    'account-deletion',
  ];
  for (const kind of kinds) {
    app.get(`/public/legal/${kind}`, (c) => {
      const locale = normalizeLegalLocale(c.req.query('lang'));
      const body = renderLegalHtml(kind, locale);
      c.header('Cache-Control', 'public, max-age=300');
      return c.html(body, 200);
    });
  }
  return app;
}
