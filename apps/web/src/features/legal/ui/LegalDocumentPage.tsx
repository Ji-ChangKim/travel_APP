import Link from 'next/link';
import {
  getLegalDocument,
  type LegalDocumentKind,
  type LegalLocale,
} from '@wherego/domain';
import { SiteFooter } from '@/components/layout/SiteFooter';
import './legal.css';

const NAV_ITEMS: readonly {
  kind: LegalDocumentKind;
  href: string;
  label: string;
}[] = [
  { kind: 'privacy', href: '/privacy', label: '개인정보 처리방침' },
  { kind: 'terms', href: '/terms', label: '서비스 이용약관' },
  {
    kind: 'account-deletion',
    href: '/account-deletion',
    label: '계정·데이터 삭제 안내',
  },
];

export function LegalDocumentPage({
  kind,
  locale = 'ko',
}: {
  kind: LegalDocumentKind;
  locale?: LegalLocale;
}) {
  const doc = getLegalDocument(kind, locale);

  return (
    <div className="legal-shell">
      <header className="legal-header">
        <div className="legal-container">
          <div className="legal-top">
            <Link href="/" className="legal-brand">
              TripPrint
            </Link>
            <Link href="/" className="legal-tab">
              서비스 소개로 돌아가기
            </Link>
          </div>
          <nav className="legal-tabs" aria-label="약관 및 개인정보 안내">
            {NAV_ITEMS.map((item) => {
              const active = item.kind === doc.kind;
              return (
                <Link
                  key={item.kind}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`legal-tab${active ? ' legal-tab-active' : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="legal-main">
        <div className="legal-container">
          <h1 className="legal-title">{doc.title}</h1>
          <p className="legal-subtitle">{doc.subtitle}</p>
          <div className="legal-meta">
            {doc.effectiveLabel} · v{doc.version}
          </div>

          <section className="legal-summary">
            <h2>{doc.summaryTitle}</h2>
            <ul>
              {doc.summaryBullets.map((bullet, idx) => (
                <li key={`${doc.kind}-bullet-${idx}`}>{bullet}</li>
              ))}
            </ul>
          </section>

          {doc.articles.map((article) => (
            <section key={article.id} id={article.id} className="legal-article">
              <h2>{article.title}</h2>
              <p>{article.body}</p>
            </section>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
