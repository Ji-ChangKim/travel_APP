import type { Href } from 'expo-router';
import { useTripStore } from '@/stores/useTripStore';
import { fetchUserProfile } from '@/services/profileService';
import { pendingAuthDestination } from '@/features/workspace/hub/model/mapsShare';
import { authReturn, authReturnPath, type AuthReturn } from './authReturn';
import {
  localGuestTrips,
  linkedGuestTrip,
  linkedGuestTarget,
} from '@/services/guestImportService';

// 인증 후 기본 프로필을 확인하고 원래 요청한 행동을 이어간다.
export function authenticatedDestination(
  next?: string,
  destination?: string,
  tripId?: string,
  context: AuthReturn = {},
): Promise<Href> {
  // 로그인 이벤트에서 받은 실제 회원 UUID만 상세 조회에 사용한다.
  return memberDestination(
    useTripStore.getState().currentUser?.id,
    next,
    destination,
    tripId,
    context,
  );
}

// 확인된 회원 프로필을 반영한 뒤 기존 여행이나 홈으로 복귀한다.
function memberDestination(
  id: string | undefined,
  next?: string,
  destination?: string,
  tripId?: string,
  context: AuthReturn = {},
): Promise<Href> {
  // 프로필 조회 실패는 설정 절차를 건너뛰지 않는다.
  return !id
    ? Promise.resolve({
        pathname: '/login',
        params: authReturn(next, destination, tripId, context),
      })
    : fetchUserProfile(id).then((profile) => {
        // 조회 중 다른 계정으로 바뀌면 이전 요청을 적용하지 않는다.
        return !profile || useTripStore.getState().currentUser?.id !== id
          ? {
              pathname: '/login',
              params: authReturn(next, destination, tripId, context),
            }
          : (useTripStore.getState().updateProfile(profile),
            completedDestination(next, destination, tripId, false, context));
      });
}

// 닉네임을 아직 정하지 않은 게스트·회원만 프로필 만들기를 거친다.
// 값이 없는 과거 프로필은 이미 쓰던 사용자이므로 다시 묻지 않는다.
export function needsProfileSetup(
  account: { nicknameConfigured?: boolean } | null | undefined,
): boolean {
  return account?.nicknameConfigured === false;
}

// 설정을 마친 회원은 대기 초대·장소 공유 또는 새 여행 작성으로 돌아간다.
export function completedDestination(
  next?: string,
  destination?: string,
  tripId?: string,
  linkChecked = false,
  context: AuthReturn = {},
): Promise<Href> {
  const account = useTripStore.getState().currentUser;
  if (needsProfileSetup(account))
    return Promise.resolve({
      pathname: '/profile-setup',
      params: authReturn(next, destination, tripId, context),
    });
  if (
    !linkChecked &&
    account &&
    account.authProvider !== 'guest' &&
    next !== 'community' &&
    next !== 'account'
  ) {
    return localGuestTrips().then(async (local) => {
      const needsLink =
        local &&
        (
          await Promise.all(
            local.document.trips.map(
              async (item) =>
                !(await linkedGuestTrip(account.id, item.trip.id)),
            ),
          )
        ).some(Boolean);
      if (needsLink)
        return {
          pathname: '/login',
          params: {
            ...authReturn(next, destination, tripId, context),
            link: '1',
          },
        };
      const serverTrip = tripId && (await linkedGuestTrip(account.id, tripId));
      const targetRef = tripId
        ? await linkedGuestTarget(account.id, tripId, context.targetRef)
        : context.targetRef;
      return completedDestination(
        next,
        destination,
        serverTrip || tripId,
        true,
        { ...context, targetRef },
      );
    });
  }
  // 외부에서 임의 복귀 경로를 전달할 수 없도록 고정 경로만 사용한다.
  return pendingAuthDestination().then((pending) => {
    // 초대·공유를 우선하고 검증한 원래 화면으로 돌아간다.
    return authReturnPath(
      authReturn(next, destination, tripId, context),
      pending,
    );
  });
}
