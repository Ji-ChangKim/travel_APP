import type { Metadata } from 'next';
import { LegalDocumentPage } from '@/features/legal/ui/LegalDocumentPage';

export const metadata: Metadata = {
  title: '계정 및 데이터 삭제 안내 · TripPrint',
  description:
    'TripPrint 회원 탈퇴 및 계정·여행·영수증 데이터 영구 파기 절차 안내 (Google Play 데이터 보안 기준).',
  robots: { index: true, follow: true },
};

export default function AccountDeletionGuidePage() {
  return <LegalDocumentPage kind="account-deletion" />;
}
