import type { Metadata } from 'next';
import { LegalDocumentPage } from '@/features/legal/ui/LegalDocumentPage';

export const metadata: Metadata = {
  title: '개인정보 처리방침 · TripPrint',
  description:
    'TripPrint 개인정보 처리방침, Google 계정 연동 최소 수집 항목, 클라우드·기기 분리 보관 및 즉시 계정 삭제(파기) 안내.',
  robots: { index: true, follow: true },
};

export default function PrivacyPolicyPage() {
  return <LegalDocumentPage kind="privacy" />;
}
