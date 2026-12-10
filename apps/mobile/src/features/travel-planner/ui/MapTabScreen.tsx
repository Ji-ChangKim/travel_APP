import { useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type {
  WorkspaceDay,
  WorkspaceSchedule,
  WorkspaceSnapshot,
} from '@wherego/domain';
import ActionSheet from '@/components/ui/ActionSheet';
import AppText from '@/components/ui/AppText';
import DesignButton from '@/components/ui/DesignButton';
import { useTripStore } from '@/stores/useTripStore';
import {
  tripListQueryOptions,
  workspaceQueryOptions,
} from '@/features/workspace/shared/manager/tripQueries';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { selectMapTabDay } from '../model/plannerDraft';
import PlannerMapCanvas from './PlannerMapCanvas';
import TripOverviewMap from './TripOverviewMap';
import { routeDirectionsUrl } from '../model/routeDirections';
import { upcomingTrip } from './HomeScreen';
import {
  PlannerButton,
  PlannerEmpty,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';

export { routeDirectionsUrl };

function localToday(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

// 고른 여행의 DAY별 방문지를 지도와 하단 패널로 보여 준다.
export default function MapTabScreen() {
  useLocale();
  const router = useRouter();
  const user = useTripStore((state) => state.currentUser);
  const owner = user?.id || '';
  const trips = useQuery({
    ...tripListQueryOptions(owner),
    enabled: Boolean(owner),
    networkMode: 'always',
  });
  const [chosenTripId, setChosenTripId] = useState('');
  const [chosenDayId, setChosenDayId] = useState('');
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const today = localToday();
  const tripId =
    chosenTripId ||
    (trips.data
      ? (upcomingTrip(trips.data, today) || trips.data[0])?.id || ''
      : '');
  const workspace = useQuery({
    ...workspaceQueryOptions(owner, tripId),
    enabled: Boolean(owner && tripId),
    networkMode: 'always',
  });
  const active = workspace.data
    ? selectMapTabDay(workspace.data, chosenDayId)
    : null;
  const title = workspace.data?.trip.title || tp('mapTab');
  return (
    <PlannerScreen
      title={title}
      root
      testID="planner-map-tab"
      actions={
        trips.data && trips.data.length > 1
          ? [
              {
                icon: 'more',
                label: tp('chooseTrip'),
                expanded: choosing,
                onPress: () => setChoosing(true),
              },
            ]
          : undefined
      }
      canvas={
        workspace.data && active ? (
          <MapCanvasWithSearch
            city={active.destination.city}
            country={active.destination.country}
            visits={active.visits}
            selectedId={selectedVisitId}
            onSelect={setSelectedVisitId}
            onSearch={() =>
              router.push({
                pathname: '/places',
                params: {
                  tripId,
                  ...(active.day ? { dayId: active.day.id } : {}),
                },
              })
            }
          />
        ) : undefined
      }
    >
      {trips.isLoading || (tripId && workspace.isLoading) ? (
        <PlannerLoading />
      ) : trips.error || workspace.error ? (
        <>
          <PlannerNotice copy="loadFailed" warning />
          <PlannerButton
            copy="reload"
            onPress={() => {
              void trips.refetch();
              if (tripId) void workspace.refetch();
            }}
          />
        </>
      ) : workspace.data && active ? (
        <DayRoutePanel
          snapshot={workspace.data}
          day={active.day}
          visits={active.visits}
          selectedId={selectedVisitId}
          onSelectDay={(nextDayId) => {
            setChosenDayId(nextDayId);
            setSelectedVisitId(null);
          }}
          onSelectVisit={setSelectedVisitId}
        />
      ) : (
        <PlannerEmpty
          copy="mapNoTrips"
          icon="map-outline"
          action={
            <PlannerButton
              copy="newTrip"
              icon="add-outline"
              primary
              onPress={() => router.push('/new-trip')}
            />
          }
        />
      )}
      <ActionSheet
        visible={choosing}
        title={tp('chooseTrip')}
        onClose={() => setChoosing(false)}
      >
        {(trips.data || []).map((trip) => (
          <DesignButton
            key={trip.id}
            label={trip.title}
            selected={trip.id === tripId}
            onPress={() => {
              setChosenTripId(trip.id);
              setChosenDayId('');
              setSelectedVisitId(null);
              setChoosing(false);
            }}
          />
        ))}
      </ActionSheet>
    </PlannerScreen>
  );
}

// 지도 위에 선택한 DAY의 핀과 장소 검색 진입 버튼을 함께 둔다.
function MapCanvasWithSearch({
  city,
  country,
  visits,
  selectedId,
  onSelect,
  onSearch,
}: {
  city: string;
  country: string;
  visits: WorkspaceSchedule[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSearch: () => void;
}) {
  const { color } = useTransitTheme();
  const useNativeMap =
    visits.some((visit) => visit.location) &&
    ((Platform.OS === 'ios' && !visits.some((visit) => visit.googlePlaceId)) ||
      (Platform.OS === 'android' &&
        Constants.expoConfig?.extra?.androidMapsEnabled));
  return (
    <View style={s.mapSurface}>
      {useNativeMap ? (
        <PlannerMapCanvas
          visits={visits}
          selectedId={selectedId}
          onSelect={onSelect}
          fill
        />
      ) : (
        <TripOverviewMap
          city={city}
          country={country}
          visits={visits}
          selectedId={selectedId}
          onSelect={onSelect}
          expanded
        />
      )}
      <Pressable
        testID="map-tab-search"
        accessibilityRole="button"
        accessibilityLabel={tp('mapSearch')}
        onPress={onSearch}
        style={[
          s.search,
          { backgroundColor: color.surface, borderColor: color.border },
        ]}
      >
        <Ionicons
          accessible={false}
          name="search-outline"
          size={numberToken('primitive.dimension.iconLarge')}
          color={color.secondary}
        />
        <PlannerText role="support" muted>
          {tp('mapSearch')}
        </PlannerText>
      </Pressable>
    </View>
  );
}

// 하단 패널: DAY 선택, 그날 장소 목록(지도 핀 번호 일치), Google 지도 길찾기.
function DayRoutePanel({
  snapshot,
  day,
  visits,
  selectedId,
  onSelectDay,
  onSelectVisit,
}: {
  snapshot: WorkspaceSnapshot;
  day: WorkspaceDay | undefined;
  visits: WorkspaceSchedule[];
  selectedId: string | null;
  onSelectDay: (dayId: string) => void;
  onSelectVisit: (visitId: string) => void;
}) {
  const { color } = useTransitTheme();
  const directions = routeDirectionsUrl(visits);
  const [openFailed, setOpenFailed] = useState(false);
  if (!day) return <PlannerEmpty copy="emptyDay" icon="calendar-outline" />;
  return (
    <View style={s.panel} testID="map-tab-route-panel">
      <ScrollView horizontal style={s.dayRow} contentContainerStyle={s.days}>
        {snapshot.days.map((item) => (
          <DesignButton
            key={item.id}
            size="chip"
            label={tp('dayLabel', item.dayNumber)}
            selected={item.id === day.id}
            selectionStyle="fill"
            onPress={() => onSelectDay(item.id)}
          />
        ))}
      </ScrollView>
      {day.tripDate ? (
        <PlannerText role="support" muted>
          {day.tripDate}
        </PlannerText>
      ) : null}
      <PlannerText role="section">
        {day.planTitle || tp('dayLabel', day.dayNumber)}
      </PlannerText>
      <PlannerText role="support" muted>
        {tp('placesCount', visits.length)}
      </PlannerText>
      {visits.length ? (
        <View style={s.visitList}>
          {visits.map((visit, index) => {
            const active = visit.id === selectedId;
            return (
              <Pressable
                key={visit.id}
                testID={`map-tab-visit-${index + 1}`}
                accessibilityRole="button"
                accessibilityLabel={`${index + 1}. ${visit.title}`}
                accessibilityState={{ selected: active }}
                onPress={() => onSelectVisit(visit.id)}
                style={({ pressed }) => [
                  s.visitRow,
                  {
                    backgroundColor:
                      active || pressed ? color.selected : color.muted,
                  },
                ]}
              >
                <View
                  accessible={false}
                  style={[s.visitBadge, { backgroundColor: color.surface }]}
                >
                  <AppText style={[s.visitOrdinal, { color: color.link }]}>
                    {index + 1}
                  </AppText>
                </View>
                <View style={s.visitCopy}>
                  <PlannerText role="bodyStrong">{visit.title}</PlannerText>
                  {visit.address ? (
                    <PlannerText role="support" muted>
                      {visit.address}
                    </PlannerText>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {directions ? (
        <PlannerButton
          copy="routeDirections"
          icon="navigate-outline"
          primary
          onPress={() => {
            setOpenFailed(false);
            void Linking.openURL(directions).catch(() => setOpenFailed(true));
          }}
        />
      ) : (
        <PlannerNotice copy="routeNeedsTwoPlaces" />
      )}
      {openFailed ? <PlannerNotice copy="mapsOpenFailed" warning /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  mapSurface: { flex: 1, minHeight: 240 },
  search: {
    position: 'absolute',
    top: transitSpace[4],
    left: transitSpace[4],
    right: transitSpace[4],
    minHeight: numberToken('primitive.dimension.touch'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[3],
    paddingHorizontal: transitSpace[4],
    borderWidth: numberToken('primitive.border.hairline'),
    borderRadius: transitRadius.control,
  },
  panel: { gap: transitSpace[3] },
  dayRow: { flexGrow: 0 },
  days: { gap: transitSpace[2] },
  visitList: { gap: transitSpace[2] },
  visitRow: {
    minHeight: numberToken('primitive.dimension.touch'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[3],
    paddingHorizontal: transitSpace[3],
    paddingVertical: transitSpace[2],
    borderRadius: transitRadius.control,
  },
  visitBadge: {
    minWidth: transitSpace[8],
    minHeight: transitSpace[8],
    borderRadius: transitRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: transitSpace[1],
  },
  visitOrdinal: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  visitCopy: { flex: 1, minWidth: 0, gap: transitSpace[1] / 2 },
});
