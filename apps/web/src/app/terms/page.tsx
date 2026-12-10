import type { Metadata } from 'next';
import { LegalDocumentPage } from '@/features/legal/ui/LegalDocumentPage';

export const metadata: Metadata = {
  title: '서비스 이용약관 · TripPrint',
  description:
    'TripPrint 여행 계획, 영수증·방문 기록 정리, 게스트 기기 저장 및 읽기 전용 일정 공유 서비스 이용약관.',
  robots: { index: true, follow: true },
};

export default function TermsOfServicePage() {
  return <LegalDocumentPage kind="terms" />;
}
