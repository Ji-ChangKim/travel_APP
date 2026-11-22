import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import HomeHeader from '@/components/navigation/HomeHeader';
import Text from '@/components/ui/AppText';
import DesignButton from '@/components/ui/DesignButton';
import HaruState from '@/components/feedback/HaruState';
import { colors } from '@/constants/theme';
import { onGnbScroll } from '@/components/navigation/navigationScroll';
import { useLocale } from '@/features/localization/localeState';
import { placeName, t } from '@/features/localization/translate';
import { useTripStore } from '@/stores/useTripStore';
import { useAuthReady } from '@/features/auth/manager/AuthBridge';
import { tripListQueryOptions } from '../../shared/manager/tripQueries';
import { useTripDateRefresh } from '../../shared/manager/useTripDateRefresh';
import { readCreationDrafts } from '../manager/creationDraftStorage';
import {
  homeDaysLeft,
  homeTravelGroups,
  type HomeTravel,
} from '../../home/model/homeTravelModel';
import { homeStageStyles as s_stage } from '../../home/styles/homeStageStyles';
import { homeTravelStyles as s } from '../../home/styles/homeTravelStyles';
import HaruDailyTip from '../../home/ui/HaruDailyTip';
import HomeActionSheets from '../../home/ui/HomeActionSheets';
import {
  HomeCityGrid,
  HomeQuickMenu,
  HomeStartCard,
  HomeVerifiedCoursesSection,
} from '../../home/ui/HomeConciergeSections';
import HomeStage from '../../home/ui/HomeStage';
import HomeTravelCard, {
  matchDiscoveryDestination,
} from '../../home/ui/HomeTravelCard';

// 계정 변경 시 이전 사용자의 펼침·조회 상태를 새 화면으로 교체한다.
export default function PlanningStartScreen() {
  // 현재 로그인한 사용자 ID와 게스트 여부, 표시 이름을 구독한다.
  const userId = useTripStore((state) => {
    // 사용자 식별자가 없으면 빈 문자열로 처리한다.
    return state.currentUser?.id || '';
  });
  const isGuest = useTripStore((state) => {
    // 게스트 세션인지 확인한다.
    return state.currentUser?.authProvider === 'guest';
  });
  const nickname = useTripStore((state) => {
    // 정식 프로필의 닉네임을 인사말에 사용한다.
    return state.currentUser?.nickname || '';
  });
  return (
    <TravelHome
      key={userId}
      userId={userId}
      isGuest={isGuest}
      nickname={nickname}
    />
  );
}

// 사용자의 여행 생애주기(여행 전·중·후 및 빈 상태)에 맞춰 동적으로 변모하는 컨시어지 홈을 렌더링한다.
function TravelHome({
  userId,
  isGuest,
  nickname,
}: {
  userId: string;
  isGuest: boolean;
  nickname: string;
}) {
  useLocale();
  useTripDateRefresh();
  // 라우터·인증 준비 상태·바텀시트 열림 상태·여행/초안 쿼리를 준비한다.
  const router = useRouter();
  const ready = useAuthReady((state) => {
    // 인증 브리지 초기화 완료 여부를 읽는다.
    return state.ready;
  });
  const [expanded, setExpanded] = useState(false);
  const [receiptSelection, setReceiptSelection] = useState(false);
  const [checklistSelection, setChecklistSelection] = useState(false);
  const [safetySheetOpen, setSafetySheetOpen] = useState(false);
  const trips = useQuery({
    ...tripListQueryOptions(userId),
    enabled: Boolean(ready && userId),
  });
  const drafts = useQuery({
    queryKey: ['creation-drafts', userId],
    queryFn: () => {
      // 계정에 저장된 작성 중 초안 목록을 조회한다.
      return readCreationDrafts(userId);
    },
    enabled: Boolean(ready && userId && !isGuest),
    retry: false,
  });
  const refreshTrips = trips.refetch;
  const refreshDrafts = drafts.refetch;
  useFocusEffect(
    useCallback(() => {
      // 홈 화면 포커스 시 서버 여행과 임시 초안을 최신 상태로 갱신한다.
      if (ready && userId) {
        void refreshTrips();
        if (!isGuest) void refreshDrafts();
      }
    }, [ready, userId, isGuest, refreshTrips, refreshDrafts]),
  );
  const groups = homeTravelGroups(
    trips.isError ? [] : trips.data || [],
    isGuest || drafts.isError ? [] : drafts.data || [],
  );
  const loading =
    !ready ||
    Boolean(userId && (trips.isPending || (!isGuest && drafts.isPending)));
  const empty =
    !groups.upcoming &&
    !groups.active.length &&
    !groups.undated.length &&
    !groups.scheduled.length;
  const showEmptyPlanner =
    !loading && empty && !trips.isError && !drafts.isError;
  const leadTrip = groups.active[0] || groups.upcoming;
  const leadCity = leadTrip
    ? matchDiscoveryDestination(leadTrip.city, leadTrip.title)
    : undefined;

  // 새 여행 생성 페이지로 이동한다.
  function create() {
    // 기본 생성 경로로 이동한다.
    router.push('/new-trip');
  }

  // 다녀온 여행 기록 모드로 새 여행 생성 페이지를 연다.
  function createRecord() {
    router.push({ pathname: '/new-trip', params: { mode: 'record' } });
  }

  // 특정 추천 도시가 선택된 상태로 새 여행 생성 페이지를 연다.
  function createWithDestination(destinationKey: string) {
    // 선택한 도시 키를 쿼리 파라미터로 전달해 첫 입력 단계를 단축한다.
    router.push({
      pathname: '/new-trip',
      params: { destination: destinationKey },
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={s.screen}>
      <HomeHeader
        signedIn={Boolean(userId)}
        ready={ready}
        variant="travel-home"
      />
      <ScrollView
        testID="travel-home"
        contentContainerStyle={s.content}
        onScroll={onGnbScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={
              !loading &&
              (trips.isRefetching || (!isGuest && drafts.isRefetching))
            }
            onRefresh={() => {
              // 당겨서 새로고침 시 여행 목록과 초안 목록을 다시 불러온다.
              if (ready && userId) {
                void refreshTrips();
                if (!isGuest) void refreshDrafts();
              }
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <HomeStage
          photoKey={leadCity?.key || 'danang'}
          headline={stageHeadline(leadTrip, groups.active.length > 0, nickname)}
          caption={leadTrip?.startDate ? stageDates(leadTrip) : undefined}
          onOpenGuide={
            leadCity
              ? () => router.push(`/destinations/${leadCity.key}`)
              : undefined
          }
        >
          {loading ? (
            <View style={s_stage.loading}>
              <HaruState
                kind="loading"
                title={t('내 여행 불러오는 중…')}
                compact
              />
            </View>
          ) : groups.active[0] ? (
            <HomeTravelCard
              item={groups.active[0]}
              userId={userId}
              inTrip
              hero
            />
          ) : groups.upcoming ? (
            <View testID="home-upcoming">
              <HomeTravelCard item={groups.upcoming} userId={userId} hero />
            </View>
          ) : (
            <HomeStartCard
              ready={ready}
              empty={showEmptyPlanner}
              onCreate={create}
            />
          )}
        </HomeStage>

        <HomeQuickMenu
          ready={ready}
          hasTrip={Boolean(leadTrip)}
          onCreate={create}
          onCreateRecord={createRecord}
          onOpenReceipts={() => setReceiptSelection(true)}
          onOpenChecklist={() => setChecklistSelection(true)}
          onOpenSafetyGuide={() => setSafetySheetOpen(true)}
        />

        <HomeConciergeMainBody
          userId={userId}
          loading={loading}
          tripsError={trips.isError}
          draftsError={drafts.isError}
          groups={groups}
          onRefetchTrips={() => {
            // 여행 목록 조회 실패 시 재시도한다.
            void trips.refetch();
          }}
          onRefetchDrafts={() => {
            // 초안 목록 조회 실패 시 재시도한다.
            void drafts.refetch();
          }}
        />

        {!loading && groups.scheduled.length > 0 && (
          <View testID="home-scheduled" style={s.section}>
            <View style={s.heading}>
              <Text accessibilityRole="header" style={s.title}>
                {t('예정된 여행')} {groups.scheduled.length}
              </Text>
              <DesignButton
                label={t('전체보기')}
                variant="quiet"
                onPress={() => {
                  // 내 여행 전체 목록 화면으로 이동한다.
                  router.push('/plans');
                }}
              />
            </View>
            {groups.scheduled.slice(0, 3).map((item) => {
              // 최대 3개의 추가 예정 여행 카드를 표시한다.
              return (
                <HomeTravelCard key={item.id} item={item} userId={userId} />
              );
            })}
          </View>
        )}

        {!loading && groups.undated.length > 0 && (
          <View testID="home-undated" style={s.section}>
            <Text accessibilityRole="header" style={s.title}>
              {t('작성 중인 일정')}
            </Text>
            {groups.undated.map((item) => {
              // 출발일 미정 여행이나 서버 초안을 이어쓰기 카드로 표시한다.
              return (
                <HomeTravelCard key={item.id} item={item} userId={userId} />
              );
            })}
          </View>
        )}

        <HomeCityGrid
          onOpenGuide={(key) => router.push(`/destinations/${key}`)}
        />

        <HomeVerifiedCoursesSection
          onStartCourse={createWithDestination}
          onOpenGuide={(key) => router.push(`/destinations/${key}`)}
        />

        <View style={s.section}>
          <DesignButton
            label={t('전체 여행 관리')}
            variant="quiet"
            onPress={() => {
              // 내 여행 탭으로 이동한다.
              router.push('/plans');
            }}
          />
          {groups.undated.length > 0 && (
            <DesignButton
              label={t('작성 중인 계획 관리')}
              variant="quiet"
              onPress={() => {
                // 작성 중인 계획 관리 시트를 연다.
                setExpanded(true);
              }}
            />
          )}
        </View>
        <HaruDailyTip />
      </ScrollView>
      <HomeActionSheets
        userId={userId}
        ready={ready}
        loading={loading}
        tripsError={trips.isError}
        tripsData={trips.data || []}
        onRefetchTrips={() => {
          // 시트 내부에서 여행 목록 재조회를 실행한다.
          void trips.refetch();
        }}
        receiptSelection={receiptSelection}
        setReceiptSelection={setReceiptSelection}
        checklistSelection={checklistSelection}
        setChecklistSelection={setChecklistSelection}
        safetySheetOpen={safetySheetOpen}
        setSafetySheetOpen={setSafetySheetOpen}
        expanded={expanded}
        setExpanded={setExpanded}
        onCreate={create}
      />
    </SafeAreaView>
  );
}

// 사진 위 제목은 여행 상태에 맞는 한 문장만 보여 준다.
function stageHeadline(
  trip: HomeTravel | undefined,
  active: boolean,
  nickname: string,
): string {
  if (!trip)
    return nickname.trim()
      ? t('{p0}님,\n어디로 떠날까요?', { p0: nickname.trim() })
      : t('어디로 떠날까요?');
  const city = placeName(trip.city || trip.country) || t('여행');
  const days = homeDaysLeft(trip);
  if (active)
    return t('{p0} 여행 {p1}일차', { p0: city, p1: Math.abs(days) + 1 });
  return days === 0
    ? t('{p0} 여행,\n오늘 출발해요', { p0: city })
    : t('{p0} 여행까지\nD-{p1}', { p0: city, p1: days });
}

// 여행 날짜를 사진 위 보조 문구로 표시한다.
function stageDates(trip: HomeTravel): string {
  return [trip.startDate, trip.endDate].filter(Boolean).join(' ~ ');
}

// 사진 아래에 이어지는 오류 안내와 추가 여행을 상태에 맞게 표시한다.
function HomeConciergeMainBody({
  userId,
  loading,
  tripsError,
  draftsError,
  groups,
  onRefetchTrips,
  onRefetchDrafts,
}: {
  userId: string;
  loading: boolean;
  tripsError: boolean;
  draftsError: boolean;
  groups: ReturnType<typeof homeTravelGroups>;
  onRefetchTrips: () => void;
  onRefetchDrafts: () => void;
}) {
  if (loading) return null;
  return (
    <>
      {tripsError && (
        <View style={s.section}>
          <Text accessibilityRole="alert">
            {t('내 여행을 불러오지 못했어요')}
          </Text>
          <DesignButton
            label={t('내 여행 다시 불러오기')}
            onPress={onRefetchTrips}
          />
        </View>
      )}
      {draftsError && (
        <View style={s.section}>
          <Text accessibilityRole="alert">
            {t('임시 계획을 불러오지 못했어요.')}
          </Text>
          <DesignButton
            label={t('임시 계획 다시 불러오기')}
            onPress={onRefetchDrafts}
          />
        </View>
      )}
      {groups.active.length > 1 && (
        <View style={s.section}>
          <Text accessibilityRole="header" style={s.title}>
            {t('여행 중')}
          </Text>
          {groups.active.slice(1).map((item) => (
            <HomeTravelCard key={item.id} item={item} userId={userId} inTrip />
          ))}
        </View>
      )}
      {groups.active.length > 0 && groups.upcoming && (
        <View testID="home-upcoming" style={s.section}>
          <Text accessibilityRole="header" style={s.title}>
            {t('다가오는 여행')}
          </Text>
          <HomeTravelCard item={groups.upcoming} userId={userId} />
        </View>
      )}
      {!groups.active.length &&
        !groups.upcoming &&
        groups.past &&
        groups.past.length > 0 && (
          <View style={s.section}>
            <Text accessibilityRole="header" style={s.title}>
              {t('다녀온 여행 정리')}
            </Text>
            {groups.past.slice(0, 1).map((item) => (
              <HomeTravelCard
                key={item.id}
                item={item}
                userId={userId}
                inTrip
              />
            ))}
          </View>
        )}
    </>
  );
}
