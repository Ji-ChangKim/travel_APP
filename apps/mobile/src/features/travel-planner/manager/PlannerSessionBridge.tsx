import { useEffect } from 'react';
import { useTripStore } from '@/stores/useTripStore';
import { plannerKey, usePlannerStore } from './plannerStore';
import { restorePendingPlans } from './pendingPlanStorage';
import { plannerDatabaseEnabled } from '@/services/deviceDatabasePolicy';

export default function PlannerSessionBridge() {
  const owner = useTripStore((state) => state.currentUser?.id);
  useEffect(() => {
    if (!owner) return;
    usePlannerStore.setState({
      restoringOwner: owner,
      restorationReady: !plannerDatabaseEnabled,
    });
    if (!plannerDatabaseEnabled) return;
    let active = true;
    void restorePendingPlans(owner)
      .then((sessions) => {
        if (!active || useTripStore.getState().currentUser?.id !== owner)
          return;
        for (const session of sessions) {
          const key = plannerKey(owner, session.routeId);
          if (!usePlannerStore.getState().sessions[key])
            usePlannerStore.getState().set(key, session);
        }
        usePlannerStore.setState({ restorationReady: true });
      })
      .catch(() => {
        // 복원 실패를 빈 기록으로 표시하지 않는다. 원본 행은 보존하고 내 여행에 복구 안내를 남긴다.
        if (active && useTripStore.getState().currentUser?.id === owner)
          usePlannerStore.setState({
            restoreFailed: true,
            restorationReady: true,
          });
      });
    return () => {
      active = false;
    };
  }, [owner]);
  useEffect(
    () =>
      useTripStore.subscribe((state, previous) => {
        if (state.currentUser?.id === previous.currentUser?.id) return;
        // 계정이 바뀌면 이전 개인 초안과 늦은 화면 응답을 새 계정에서 사용할 수 없게 한다.
        usePlannerStore.setState((state) => ({
          sessions: {},
          restoreFailed: false,
          generation: state.generation + 1,
          restoringOwner: null,
          restorationReady: false,
        }));
      }),
    [],
  );
  return null;
}
