import { t, tripTitle } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import { returnToScreen } from '@/components/navigation/navigationModel';
import { useWebHydrated } from '@/components/navigation/useWebHydrated';
import { workspaceQueryOptions } from '../../shared/manager/tripQueries';
import { ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { foundationUuidSchema } from '@wherego/validation';
import Text from '@/components/ui/AppText';
import HaruState from '@/components/feedback/HaruState';
import { useTripStore } from '@/stores/useTripStore';
import { useAuthReady } from '@/features/auth/manager/AuthBridge';

import { tripPhase } from '../../shared/model/tripLifecycle';
import { useTripDateRefresh } from '../../shared/manager/useTripDateRefresh';
import { authReturn } from '../../../auth/model/authReturn';
import TripAccessFeedback from '../../hub/ui/TripAccessFeedback';
import { LedgerAction, LedgerScreen, useLedgerWide } from './LedgerUI';
import { ledgerStyles as s } from '../styles/ledgerTheme';
import LedgerDiary from './LedgerDiary';

// 신규 기록 상세도 현재 계정의 실제 멤버 원본만 읽는다.
export default function DiaryScreen() {
  useLocale();
  const hydrated = useWebHydrated();
  // 늦은 이전 계정의 조회/편집 상태를 새 계정에 적용하지 않는다.
  const userId = useTripStore((state) => {
    // 게스트도 실제 기기 원본의 소유 ID로 구분한다.
    return state.currentUser?.id || '';
  });
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  if (!hydrated)
    return (
      <LedgerScreen title={t('여행기록')}>
        <HaruState
          kind="loading"
          title={t('여행의 순간을 모으고 있어요')}
          compact
        />
      </LedgerScreen>
    );
  return <DiaryContent key={`${userId}:${id}`} id={id} userId={userId} />;
}

// 인증 복원·조회 실패·빈 원본을 서로 다른 화면 상태로 처리한다.
function DiaryContent({ id, userId }: { id: string; userId: string }) {
  useLocale();
  // 날짜 상태와 현재 기기 폭은 원본을 수정하지 않는다.
  useTripDateRefresh();
  const wide = useLedgerWide();
  const router = useRouter();
  const ready = useAuthReady((state) => {
    // 인증 복원 전 로그인 화면이 먼저 보이지 않게 한다.
    return state.ready;
  });
  const valid = foundationUuidSchema.safeParse(id).success;
  const query = useQuery({
    ...workspaceQueryOptions(userId, id),
    enabled: ready && valid && Boolean(userId),
  });
  const snapshot = query.isError ? undefined : query.data;
  return (
    <LedgerScreen
      title={tripTitle(snapshot?.trip.title || '') || t('여행기록')}
      onBack={() => {
        // 개인 기록 상세는 공개 피드가 아닌 나의 보관함으로 돌아간다.
        return returnToScreen(router, '/my-footprints');
      }}
    >
      <ScrollView contentContainerStyle={[s.content, wide && s.wideContent]}>
        {!ready || (userId && valid && query.isPending) ? (
          <HaruState
            kind="loading"
            title={t('여행의 순간을 모으고 있어요')}
            compact
          />
        ) : null}
        {ready && !userId && (
          <LedgerAction
            label={t('로그인하고 발자국 보기')}
            onPress={() => {
              // 로그인 뒤 같은 여행으로 복귀한다.
              return router.push({
                pathname: '/login',
                params: authReturn('diary', undefined, id),
              });
            }}
          />
        )}
        {!valid && (
          <Text>
            {t('여행을 찾을 수 없어요. 나의 여행 기록에서 다시 선택해 주세요.')}
          </Text>
        )}
        {query.isError && (
          <TripAccessFeedback
            error={query.error}
            target={authReturn('diary', undefined, id)}
            busy={query.isFetching}
            onRetry={() => {
              // 현재 원본만 다시 읽는다.
              return void query.refetch();
            }}
          />
        )}
        {snapshot &&
          (tripPhase(snapshot.trip) === 'COMPLETED' ||
          snapshot.trip.status === 'COMPLETED' ? (
            <LedgerDiary snapshot={snapshot} userId={userId} />
          ) : (
            <>
              <Text style={s.body}>
                {t(
                  '여행을 마치면 일정과 사진, 지출을 발자국으로 모아볼 수 있어요.',
                )}
              </Text>
              <LedgerAction
                label={t('여행 일정 열기')}
                onPress={() => {
                  // 진행 중인 여행은 실제 원본 일정으로 연결한다.
                  return router.replace(`/trips/${id}`);
                }}
              />
            </>
          ))}
      </ScrollView>
    </LedgerScreen>
  );
}
