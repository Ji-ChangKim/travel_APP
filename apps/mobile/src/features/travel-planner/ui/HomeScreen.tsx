import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { PersistedTrip } from '@wherego/domain';
import {
  calendarDateSchema,
  type DestinationDiscovery,
  type DiscoveryCity,
} from '@wherego/validation';
import DesignButton from '@/components/ui/DesignButton';
import AdBannerSlot from '@/components/ads/AdBannerSlot';
import { trackKpiEvent } from '@/services/kpiService';
import { loadDiscovery } from '@/features/workspace/community/manager/discoveryService';
import { myCities, type CityKey } from '../model/cityCatalog';
import { CitySheet, MyCityRow, PopularCityRow } from './HomeCities';
import HomeToday from './HomeToday';
import { tripCountdown } from '../model/tripGroups';
import AppText from '@/components/ui/AppText';
import { useTripStore } from '@/stores/useTripStore';
import { tripListQueryOptions } from '@/features/workspace/shared/manager/tripQueries';
import { getLocale, useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { tripPeriodText } from '../model/plannerDraft';
import {
  PlannerButton,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';

// 오늘 이후 가장 먼저 출발하는 여행 하나를 고른다. 날짜를 정하지 않은 여행은 대상이 아니다.
export function upcomingTrip(
  trips: readonly PersistedTrip[],
  today: string,
): PersistedTrip | undefined {
  return trips
    .filter(
      (trip) =>
        trip.dateMode !== 'undated' &&
        calendarDateSchema.safeParse(trip.endDate).success &&
        trip.endDate >= today,
    )
    .sort((left, right) => left.startDate.localeCompare(right.startDate))[0];
}

// 기기 날짜를 YYYY-MM-DD로 바꾼다. 여행 날짜는 달력 날짜로 저장돼 시간대 변환을 하지 않는다.
function localToday(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

const subscribeHydration = () => () => undefined;
const clientHydrated = () => true;
const serverHydrated = () => false;

// 웹 정적 HTML에는 로그인 정보·사진·아이콘 글꼴이 없다. 첫 렌더는 HTML과 같게 두고 본문은 그 뒤에 그린다.
export default function HomeScreen() {
  useLocale();
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydrated,
    serverHydrated,
  );
  if (Platform.OS === 'web' && !hydrated)
    return (
      <PlannerScreen title={tp('home')} root brand testID="planner-home">
        <PlannerLoading />
      </PlannerScreen>
    );
  return <HomePanel />;
}

// 인사 → 나의 도시 / 인기 도시 → 다가오는 여행. 서버에서 받은 실제 데이터만 보여 준다.
function HomePanel() {
  useLocale();
  const router = useRouter();
  const user = useTripStore((state) => state.currentUser);
  const query = useQuery({
    ...tripListQueryOptions(user?.id || ''),
    enabled: Boolean(user),
    networkMode: 'always',
  });
  // 인기 도시는 소개 API가 실패하면 탭째로 숨긴다(빈 화면이나 예시 데이터를 보여 주지 않는다).
  const discovery = useQuery({
    queryKey: ['public-discovery'],
    queryFn: loadDiscovery,
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
  const today = localToday();
  const cities = query.data ? myCities(query.data, today) : [];
  const popular = discovery.data ? popularOrder(discovery.data) : [];
  const images: Partial<Record<CityKey, string>> = Object.fromEntries(
    (discovery.data?.cities || []).flatMap((city) =>
      city.image ? [[city.key, city.image.url]] : [],
    ),
  );
  const [chosenTab, setTab] = useState<'mine' | 'popular' | null>(null);
  // 여행이 없으면 처음에는 인기 도시를 보여 준다.
  const tab =
    chosenTab === 'popular' && popular.length
      ? 'popular'
      : chosenTab === 'mine'
        ? 'mine'
        : !cities.length && popular.length
          ? 'popular'
          : 'mine';
  const [openCity, setOpenCity] = useState<DiscoveryCity | null>(null);
  useEffect(() => {
    trackKpiEvent('app_open');
  }, []);
  const handleOpenCity = (city: DiscoveryCity) => {
    trackKpiEvent('destination_view', {
      cityKey: city.key,
      dedupeKey: `sheet:${city.key}`,
    });
    setOpenCity(city);
  };
  const nickname = user?.nickname?.trim();
  // 기기 날짜로 여행 중인 여행을 고른다. 여행지 날짜 확인은 '여행 중' 카드가 다시 한다.
  const ongoing = query.data?.find((trip) => {
    const countdown = tripCountdown(trip, today);
    return countdown?.kind === 'today' || countdown?.kind === 'during';
  });
  const upcoming = query.data ? upcomingTrip(query.data, today) : undefined;
  // 여행 중 카드와 같은 여행이면 다가오는 여행 카드를 다시 보여 주지 않는다.
  const next = upcoming?.id === ongoing?.id ? undefined : upcoming;
  return (
    <PlannerScreen title={tp('home')} root brand testID="planner-home">
      <View style={s.greeting}>
        <PlannerText role="display">
          {ongoing
            ? tp('homeGreetingTravelling', nickname || tp('nicknameFallback'))
            : nickname
              ? tp('homeGreeting', nickname)
              : tp('homeGreetingAnonymous')}
        </PlannerText>
        <PlannerText muted>
          {tp(ongoing ? 'homeSubTravelling' : 'homeSub')}
        </PlannerText>
      </View>
      {ongoing && user ? (
        <HomeToday
          owner={user.id}
          trip={ongoing}
          onOpen={() =>
            router.push({ pathname: '/trips/[id]', params: { id: ongoing.id } })
          }
        />
      ) : null}
      <View style={s.section}>
        {popular.length ? (
          <View style={s.tabs} accessibilityRole="tablist">
            <DesignButton
              size="chip"
              selectionStyle="fill"
              label={tp('myCities')}
              selected={tab === 'mine'}
              onPress={() => setTab('mine')}
            />
            <DesignButton
              size="chip"
              selectionStyle="fill"
              label={tp('popularCities')}
              selected={tab === 'popular'}
              onPress={() => setTab('popular')}
            />
          </View>
        ) : (
          <PlannerText role="section">{tp('myCities')}</PlannerText>
        )}
        {tab === 'popular' ? (
          <PopularCityRow cities={popular} onOpen={handleOpenCity} />
        ) : (
          <MyCityRow
            cities={cities}
            images={images}
            onOpenTrip={(id) =>
              router.push({ pathname: '/trips/[id]', params: { id } })
            }
            onCreate={() => router.push('/new-trip')}
          />
        )}
      </View>
      {query.isLoading ? (
        <PlannerLoading />
      ) : query.error ? (
        <PlannerNotice copy="loadFailed" warning />
      ) : next ? (
        <View style={s.section}>
          <View style={s.sectionHeading}>
            <PlannerText role="section">{tp('upcoming')}</PlannerText>
            <PlannerButton
              copy="seeAll"
              quiet
              onPress={() => router.push('/(tabs)/plans')}
            />
          </View>
          <UpcomingTripCard
            trip={next}
            onOpen={() =>
              router.push({ pathname: '/trips/[id]', params: { id: next.id } })
            }
          />
        </View>
      ) : null}
      <AdBannerSlot placement="home-feed" />
      <CitySheet
        city={openCity}
        onClose={() => setOpenCity(null)}
        onCreate={() => {
          setOpenCity(null);
          router.push('/new-trip');
        }}
      />
    </PlannerScreen>
  );
}

// 많이 읽힌 도시를 먼저, 그다음 조회가 늘어난 도시, 나머지 순으로 둔다(중복 없음).
function popularOrder(data: DestinationDiscovery): DiscoveryCity[] {
  const byKey = new Map(data.cities.map((city) => [city.key, city]));
  const keys = [
    ...new Set([
      ...data.mostRead,
      ...data.rising,
      ...data.cities.map((city) => city.key),
    ]),
  ];
  return keys.flatMap((key) => {
    const city = byKey.get(key);
    return city ? [city] : [];
  });
}

// 출발 월·일, 제목, 기간, 여행지를 한 카드로 보여 준다. 카드를 누르면 일정으로 이동한다.
function UpcomingTripCard({
  trip,
  onOpen,
}: {
  trip: PersistedTrip;
  onOpen: () => void;
}) {
  const { color } = useTransitTheme();
  const start = new Date(`${trip.startDate}T12:00:00Z`);
  const place = [trip.country, trip.city].filter(Boolean).join(' · ');
  return (
    <Pressable
      testID={`home-upcoming-${trip.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${trip.title} ${tripPeriodText(trip, getLocale())}`}
      onPress={onOpen}
      style={({ pressed }) => [
        s.tripCard,
        { backgroundColor: pressed ? color.raised : color.muted },
      ]}
    >
      <View style={s.tripHeading}>
        <View
          accessible={false}
          style={[s.dateBox, { backgroundColor: color.selected }]}
        >
          <PlannerText role="labelSmall" muted>
            {new Intl.DateTimeFormat(getLocale(), {
              month: 'short',
              timeZone: 'UTC',
            }).format(start)}
          </PlannerText>
          <AppText style={[s.dateNumber, { color: color.link }]}>
            {new Intl.DateTimeFormat(getLocale(), {
              day: 'numeric',
              timeZone: 'UTC',
            }).format(start)}
          </AppText>
        </View>
        <View style={s.tripCopy}>
          <PlannerText role="item">{trip.title}</PlannerText>
          <PlannerText role="support" muted>
            {tripPeriodText(trip, getLocale())}
          </PlannerText>
        </View>
      </View>
      {place ? (
        <View style={[s.placeRow, { borderColor: color.border }]}>
          <Ionicons
            accessible={false}
            name="location-outline"
            size={numberToken('primitive.dimension.icon')}
            color={color.link}
          />
          <View style={s.placeCopy}>
            <PlannerText role="support">{place}</PlannerText>
          </View>
          <Ionicons
            accessible={false}
            name="chevron-forward"
            size={numberToken('primitive.dimension.icon')}
            color={color.secondary}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  greeting: { gap: transitSpace[3] },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: transitSpace[2] },
  section: { gap: transitSpace[3] },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: transitSpace[2],
  },
  tripCard: {
    padding: transitSpace[4],
    borderRadius: transitRadius.card,
    gap: transitSpace[4],
  },
  tripHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[4],
  },
  dateBox: {
    minWidth: transitSpace[12],
    paddingVertical: transitSpace[2],
    paddingHorizontal: transitSpace[2],
    borderRadius: transitRadius.control,
    alignItems: 'center',
  },
  dateNumber: {
    fontSize: transitType.section.fontSize,
    lineHeight: transitType.section.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tripCopy: { flex: 1, minWidth: 0, gap: transitSpace[1] },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[2],
    borderTopWidth: numberToken('primitive.border.hairline'),
    paddingTop: transitSpace[4],
  },
  placeCopy: { flex: 1, minWidth: 0 },
});
