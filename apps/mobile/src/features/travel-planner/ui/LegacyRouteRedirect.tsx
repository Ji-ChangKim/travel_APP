import { Redirect } from 'expo-router';
import { PlannerScreen } from './PlannerUi';
import { tp } from '@/features/localization/plannerCopy';

// 기존 외부 주소도 새 루트에 연결하며 폐기된 탭을 별도 목적지로 노출하지 않는다.
export default function LegacyRouteRedirect({
  account = false,
}: {
  account?: boolean;
}) {
  return (
    <PlannerScreen root title={tp(account ? 'account' : 'trips')}>
      <Redirect href={account ? '/(tabs)/my' : '/(tabs)'} />
    </PlannerScreen>
  );
}
