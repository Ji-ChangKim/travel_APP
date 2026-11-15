import {
  clearAccountQueries,
  restoreStartupAuth,
  useAuthReady,
} from '@/features/auth/manager/AuthBridge';
import { completedDestination } from '@/features/auth/model/destination';
import { checkAppPolicy } from '@/features/startup/model/appPolicy';
import {
  completeLoading,
  useLaunchSession,
} from '@/features/startup/model/launchSession';
import {
  checkPlayUpdate,
  refreshPlayAndPolicy,
  type PlayUpdate,
} from '@/features/startup/manager/playUpdate';
import {
  checkCommonData,
  checkLocalData,
  StartupCompatibilityError,
} from '@/features/startup/manager/startupChecks';
import { markIntroSeen } from '@/features/startup/manager/startupStorage';
import {
  decideUpdate,
  failedStartupChecks,
  type PolicyResult,
} from '@/features/startup/model/updatePolicy';
import { useStartupSlow } from '@/features/startup/manager/useLaunchMotion';
import { useTripStore } from '@/stores/useTripStore';
import {
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useRouter, type Href, type ImperativeRouter } from 'expo-router';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { logPlayStoreClick } from './playStoreAction';
import { invalidateStartupAuth } from '@/features/auth/manager/authSessionRestore';
import { startupTimeoutMs } from '../model/startupDeadline';
import { Platform } from 'react-native';

// 복원 완료한 실제 프로필로 다음 화면을 결정한다.
export function restoredDestination(): Promise<Href> {
  // 로그인 이력이 없으면 시작 화면, 이 기기에서 이용 중인 게스트·회원은 BI 뒤 바로 홈으로 이동한다.
  // 프로필(닉네임)을 아직 만들지 않았으면 completedDestination이 프로필 만들기로 보낸다.
  const currentUser = useTripStore.getState().currentUser;
  if (!currentUser) return Promise.resolve('/welcome');
  if (currentUser.authProvider === 'guest') return completedDestination();
  if (!currentUser.onboardingCompleted)
    return Promise.resolve('/profile-setup');
  return completedDestination();
}

// 인트로 동안 각 점검을 독립적으로 실행한다.
export function useStartupController(foreground: boolean) {
  // 계정 복원과 공통 버전·기기 문서·Play·정책은 서로 다른 결과를 유지한다.
  const client = useQueryClient();
  const router = useRouter();
  const auth = useAuthReady();
  const user = useTripStore((state) => {
    // 계정 전환 뒤에는 이전 목적지를 적용하지 않는다.
    return state.currentUser;
  });
  const introDone = useLaunchSession((state) => {
    // 저장된 과거 연출 이력은 이번 실행의 시간을 줄이지 않는다.
    return state.introDone;
  });
  const slow = useStartupSlow(foreground);
  const [updateAccepted, setUpdateAccepted] = useState(false);
  const navigatedRef = useRef(false);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const local = useQuery({
    queryKey: ['startup', 'local'],
    queryFn: checkLocalData,
    retry: false,
    staleTime: Infinity,
  });
  const common = useQuery({
    queryKey: ['startup', 'common'],
    queryFn: () => {
      // 오프라인 복구에 필요한 기기 검사만 참조한다.
      return checkCommonData(() => {
        // 오프라인 복구가 필요할 때만 기기 검사를 읽는다.
        return local.data ? Promise.resolve(local.data) : checkLocalData();
      });
    },
    retry: false,
    staleTime: Infinity,
  });
  const play = useQuery({
    queryKey: ['startup', 'play'],
    queryFn: checkPlayUpdate,
    retry: false,
    staleTime: Infinity,
  });
  const channel =
    play.data && 'channel' in play.data ? play.data.channel : 'unknown';
  const policy = useQuery({
    queryKey: ['startup', 'policy', channel],
    queryFn: checkAppPolicy.bind(null, channel),
    enabled: play.isSuccess,
    retry: false,
    staleTime: Infinity,
  });
  const destination = useQuery({
    queryKey: ['startup', 'destination', user?.id, user?.onboardingCompleted],
    queryFn: restoredDestination,
    enabled: auth.startupReady && !auth.startupError,
    retry: false,
    staleTime: Infinity,
  });
  const decision = decideUpdate(
    policy.data?.policy || null,
    play.data || { status: 'unavailable' },
  );
  const updateAvailable =
    decision.kind !== 'pass' &&
    !(decision.kind === 'optional' && updateAccepted);
  const queries = { local, common, play, policy, destination };
  const waiting =
    Object.values(queries).some((query) => {
      // 재확인 중 이전 성공 결과만 보고 화면을 떠나지 않는다.
      return query.isFetching;
    }) || !auth.startupReady;
  useEffect(() => {
    if (!waiting || timedOut) return;
    const timer = setTimeout(() => setTimedOut(true), startupTimeoutMs);
    return () => clearTimeout(timer);
  }, [waiting, timedOut, attempt]);
  const pending = (waiting && !timedOut) || guestBusy;
  const error =
    guestError ||
    (timedOut ? '연결 상태를 확인하지 못했어요.' : null) ||
    auth.startupError ||
    local.error?.message ||
    common.error?.message ||
    (destination.error ? '여행을 열지 못했어요. 다시 시도해 주세요.' : null);
  const failure = local.error
    ? 'local'
    : timedOut
      ? 'timeout'
      : common.error instanceof StartupCompatibilityError
        ? 'incompatible'
        : common.error
          ? 'common'
          : auth.startupError
            ? 'auth'
            : destination.error
              ? 'destination'
              : null;
  // 사용자가 재확인을 선택한 경우에 설치 버전과 정책만 다시 읽는다.
  function refreshUpdate(): Promise<unknown> {
    // 채널은 설치 경로에서 다시 읽고 정책은 현재 채널에서 재조회한다.
    return refreshPlayAndPolicy(play.refetch, policy.refetch);
  }
  useStartupLifecycle({
    common,
    client,
    foreground,
    navigatedRef,
    introDone,
    auth,
    local,
    play,
    policy,
    destination,
    error,
    pending,
    updateAvailable,
    router,
  });
  return {
    introDone,
    completeIntro: completeStartupLoading,
    error,
    pending,
    updateAvailable,
    failure,
    installedVersion:
      play.data && 'installedVersionName' in play.data
        ? play.data.installedVersionName
        : undefined,
    decision,
    slow,
    guestBusy,
    retry: () => {
      setTimedOut(false);
      setGuestError(null);
      setAttempt((value) => value + 1);
      // 시간 초과 요청을 취소한 뒤 새 조회를 시작해 늦은 응답의 캐시 적용을 막는다.
      const keys = timedOut
        ? Object.keys(queries).filter((key) => {
            const query = queries[key as keyof typeof queries];
            return query.isFetching || query.isPending || query.isError;
          })
        : failedStartupChecks(queries);
      return void client
        .cancelQueries({ queryKey: ['startup'] })
        .then(() =>
          Promise.all([
            ...keys.map((key) =>
              queries[key as keyof typeof queries].refetch(),
            ),
            ...(auth.startupError || !auth.startupReady
              ? [restoreStartupAuth(clearAccountQueries.bind(null, client))]
              : []),
          ]),
        );
    },
    retryUpdate: () => {
      // 설치 불가 상태에서는 Play·정책만 다시 확인한다.
      return void refreshUpdate();
    },
    login: () => {
      if (
        !local.error &&
        !updateAvailable &&
        !(common.error instanceof StartupCompatibilityError)
      ) {
        invalidateStartupAuth();
        router.replace('/login?reauth=1');
      }
    },
    canLogin: Boolean(
      error &&
      !local.error &&
      !updateAvailable &&
      !(common.error instanceof StartupCompatibilityError),
    ),
    canGuest: Boolean(
      error &&
      !local.error &&
      !updateAvailable &&
      !(common.error instanceof StartupCompatibilityError),
    ),
    guest: async () => {
      if (
        guestBusy ||
        local.error ||
        updateAvailable ||
        common.error instanceof StartupCompatibilityError
      )
        return;
      invalidateStartupAuth();
      setGuestBusy(true);
      setGuestError(null);
      try {
        clearAccountQueries(client);
        await useTripStore
          .getState()
          .loginAsGuest(
            Platform.OS === 'ios'
              ? 'ios'
              : Platform.OS === 'android'
                ? 'android'
                : 'web',
          );
        useAuthReady.setState({
          ready: true,
          startupReady: true,
          startupError: null,
        });
        router.replace('/(tabs)');
      } catch {
        setGuestError(
          '이 기기의 여행을 시작하지 못했어요. 저장 공간을 확인하고 다시 시도해 주세요.',
        );
      } finally {
        setGuestBusy(false);
      }
    },
    acceptUpdate: () => {
      // 선택 업데이트만 이번 실행에서 미룰 수 있다.
      return decision.kind === 'optional' ? setUpdateAccepted(true) : undefined;
    },
    update: logPlayStoreClick,
  };
}

// 시작 데이터·스토어 복귀·인증 목적지 이동의 효과 수명을 관리한다.
export function useStartupLifecycle({
  common,
  client,
  foreground,
  navigatedRef,
  introDone,
  auth,
  local,
  play,
  policy,
  destination,
  error,
  pending,
  updateAvailable,
  router,
}: {
  common: UseQueryResult<
    'current' | 'unavailable' | 'changed' | 'cached',
    Error
  >;
  client: QueryClient;
  foreground: boolean;
  navigatedRef: RefObject<boolean>;
  introDone: boolean;
  auth: { ready: boolean; startupReady: boolean; startupError: string | null };
  local: UseQueryResult<'valid' | 'absent', Error>;
  play: UseQueryResult<PlayUpdate, Error>;
  policy: UseQueryResult<PolicyResult, Error>;
  destination: UseQueryResult<Href, Error>;
  error: string | null;
  pending: boolean;
  updateAvailable: boolean;
  router: ImperativeRouter;
}) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  useEffect(() => {
    // 공통 데이터 변경은 공개 조회 캐시만 제거한다.
    return common.data === 'changed'
      ? client.removeQueries({ queryKey: ['public'] })
      : undefined;
  }, [common.data, client]);
  useEffect(() => {
    // 모든 필수 점검과 연출이 끝난 뒤 현재 계정 목적지로 이동한다.
    if (
      foreground &&
      !navigatedRef.current &&
      introDone &&
      auth.startupReady &&
      local.isSuccess &&
      common.isSuccess &&
      play.isSuccess &&
      policy.isSuccess &&
      destination.data &&
      !error &&
      !pending &&
      !updateAvailable
    ) {
      // 같은 목적지로 중복 이동하지 않고 BI를 뒤로 기록하지 않는다.
      navigatedRef.current = true;
      useLaunchSession.setState({
        welcomeIntroPending: destination.data === '/welcome',
      });
      router.replace(destination.data);
    }
  }, [
    navigatedRef,
    introDone,
    foreground,
    auth.startupReady,
    local.isSuccess,
    common.isSuccess,
    play.isSuccess,
    policy.isSuccess,
    destination.data,
    error,
    pending,
    updateAvailable,
    router,
  ]);
}

// 완료 이력은 구버전 호환용으로만 남기며 이번 실행의 표시를 확정한다.
export function completeStartupLoading(): void {
  // 저장 실패와 무관하게 로딩·실패 재시도는 같은 화면을 유지한다.
  if (!useLaunchSession.getState().introDone) {
    completeLoading();
    void markIntroSeen();
  }
}
