import { useState } from 'react';
import { useWebHydrated } from '@/components/navigation/useWebHydrated';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import type { PersistedTrip } from '@wherego/domain';
import { calendarDateSchema } from '@wherego/validation';
import { useTripStore } from '@/stores/useTripStore';
import { tripListQueryOptions } from '@/features/workspace/shared/manager/tripQueries';
import { useLocale, getLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { useAppAccessibility } from '@/features/accessibility/appAccessibility';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import AppText from '@/components/ui/AppText';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import AdBannerSlot from '@/components/ads/AdBannerSlot';
import DesignButton from '@/components/ui/DesignButton';
import { removePlannerTrip } from '../manager/plannerRepository';
import { tripPeriodText } from '../model/plannerDraft';
import { groupTrips, localToday, tripCountdown } from '../model/tripGroups';
import returnedCopy from './returnedTripCopy.json';
import { usePlannerStore } from '../manager/plannerStore';
import {
  PlannerButton,
  PlannerCard,
  PlannerEmpty,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';
import copy from './tripListCopy.json';

function TripDateBadge({ trip }: { trip: PersistedTrip }) {
  const language = useLocale();
  const { color } = useTransitTheme();
  // 저장한 달력 날짜를 UTC 기준으로 표시해 기기 시간대에 따라 날짜가 바뀌지 않게 한다.
  const date =
    trip.dateMode !== 'undated' &&
    calendarDateSchema.safeParse(trip.startDate).success
      ? new Date(`${trip.startDate}T12:00:00Z`)
      : null;
  const count =
    Number.isInteger(trip.dayCount) && (trip.dayCount ?? 0) > 0
      ? trip.dayCount
      : null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.dateBadge, { backgroundColor: color.surface }]}
    >
      {date ? (
        <>
          <PlannerText role="labelSmall" muted>
            {new Intl.DateTimeFormat(getLocale(), {
              month: 'short',
              timeZone: 'UTC',
            }).format(date)}
          </PlannerText>
          <AppText style={[s.dateNumber, { color: color.link }]}>
            {new Intl.DateTimeFormat(getLocale(), {
              day: 'numeric',
              timeZone: 'UTC',
            }).format(date)}
          </AppText>
        </>
      ) : count ? (
        <>
          <PlannerText role="labelSmall" muted>
            {copy[language].dayBadge}
          </PlannerText>
          <AppText style={[s.dateNumber, { color: color.link }]}>
            {new Intl.NumberFormat(getLocale()).format(count)}
          </AppText>
        </>
      ) : (
        <Ionicons
          accessible={false}
          name="calendar-outline"
          size={numberToken('primitive.dimension.iconLarge')}
          color={color.link}
        />
      )}
    </View>
  );
}

const groupOrder = ['upcoming', 'undated', 'past'] as const;
const groupCopy = {
  upcoming: 'tripsUpcoming',
  undated: 'tripsUndated',
  past: 'tripsPast',
} as const;

function countdownText(trip: PersistedTrip, today: string): string | null {
  const countdown = tripCountdown(trip, today);
  if (!countdown) return null;
  if (countdown.kind === 'before') return tp('dDay', countdown.days);
  return tp(countdown.kind === 'today' ? 'departToday' : 'travelling');
}

// 카드 전체를 눌러 일정을 연다. 삭제는 카드 옆 별도 버튼으로 둬 실수로 누르지 않게 한다.
function TripCard({
  trip,
  today,
  stacked,
  onOpen,
  onDelete,
}: {
  trip: PersistedTrip;
  today: string;
  stacked: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const language = useLocale();
  const c = copy[language];
  const { color } = useTransitTheme();
  const period =
    tripPeriodText(trip, getLocale()) ||
    (Number.isInteger(trip.dayCount) && (trip.dayCount ?? 0) > 0
      ? tp('dayCount', trip.dayCount)
      : c.dateUnset);
  const place = [trip.country, trip.city].filter(Boolean).join(' · ');
  const countdown = countdownText(trip, today);
  return (
    <View
      testID={'trip-card-' + trip.id}
      style={[
        s.tripCard,
        { backgroundColor: color.surface, borderColor: color.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[trip.title, period, place, countdown]
          .filter(Boolean)
          .join(', ')}
        onPress={onOpen}
        style={({ pressed }) => [
          s.tripOpen,
          stacked && s.stackedHeading,
          pressed && { backgroundColor: color.muted },
        ]}
      >
        <TripDateBadge trip={trip} />
        <View style={s.tripSummary}>
          {countdown ? (
            <View style={[s.countdown, { backgroundColor: color.selected }]}>
              <AppText style={[s.countdownText, { color: color.onSelected }]}>
                {countdown}
              </AppText>
            </View>
          ) : null}
          <PlannerText role="item">{trip.title}</PlannerText>
          <PlannerText role="support" muted>
            {period}
          </PlannerText>
          {place ? (
            <View style={s.placeLine}>
              <Ionicons
                accessible={false}
                name="location-outline"
                size={numberToken('primitive.dimension.iconSmall')}
                color={color.link}
              />
              <View style={s.destinationCopy}>
                <PlannerText role="support">{place}</PlannerText>
              </View>
            </View>
          ) : null}
        </View>
      </Pressable>
      <DesignButton
        label=""
        accessibilityLabel={trip.title + ' ' + tp('deleteTrip')}
        size="icon"
        variant="quiet"
        onPress={onDelete}
        icon={(foreground) => (
          <Ionicons
            name="trash-outline"
            size={numberToken('primitive.dimension.icon')}
            color={foreground}
          />
        )}
      />
    </View>
  );
}

function TripListPanel() {
  const language = useLocale();
  const c = copy[language];
  const { color } = useTransitTheme();
  const { width } = useWindowDimensions();
  const { largeText } = useAppAccessibility();
  const user = useTripStore((state) => state.currentUser);
  const router = useRouter();
  const cache = useQueryClient();
  const query = useQuery({
    ...tripListQueryOptions(user?.id || ''),
    enabled: Boolean(user),
    networkMode: 'always',
  });
  const [deleting, setDeleting] = useState<{
    trip: PersistedTrip;
    key: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const guest = user?.authProvider === 'guest';
  const sessions = usePlannerStore((state) => state.sessions);
  const restoreFailed = usePlannerStore((state) => state.restoreFailed);
  const pending = Object.values(sessions).filter(
    (session) => session.owner === user?.id && session.pending,
  );
  async function remove() {
    if (!user || !deleting || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await removePlannerTrip(user.id, deleting.trip.id, deleting.key);
      const refreshed = await query.refetch();
      if (
        refreshed.error ||
        refreshed.data?.some((item) => item.id === deleting.trip.id)
      )
        throw new Error('DELETE_UNCONFIRMED');
      setDeleting(null);
      void cache.invalidateQueries({ queryKey: ['wherego', user.id] });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const today = localToday();
  const groups = query.data ? groupTrips(query.data, today) : null;
  const askDelete = (trip: PersistedTrip) => {
    setDeleting({ trip, key: Crypto.randomUUID() });
    setFailed(false);
  };
  const openTrip = (trip: PersistedTrip) =>
    router.push({ pathname: '/trips/[id]', params: { id: trip.id } });
  return (
    <PlannerScreen
      title={tp('trips')}
      root
      testID="planner-trip-list"
      actions={[
        {
          icon: 'add',
          label: tp('create'),
          onPress: () => router.push('/new-trip'),
        },
      ]}
    >
      <View style={s.page}>
        <PlannerButton
          label={returnedCopy[language].register}
          icon="book-outline"
          onPress={() =>
            router.push({ pathname: '/new-trip', params: { returned: '1' } })
          }
        />
        {pending.length || restoreFailed ? (
          <View style={s.savedSection}>
            <PlannerText role="section">{c.pendingTrips}</PlannerText>
            {restoreFailed ? (
              <PlannerNotice copy="pendingRestoreFailed" warning />
            ) : null}
            {pending.map((session) => (
              <PlannerCard key={session.routeId} warning>
                <PlannerText role="item">
                  {session.draft.trip.title}
                </PlannerText>
                <PlannerNotice copy="savePendingCopy" />
                <PlannerButton
                  copy="checkSave"
                  onPress={() =>
                    router.push({
                      pathname: '/trips/[id]',
                      params: { id: session.routeId },
                    })
                  }
                />
              </PlannerCard>
            ))}
          </View>
        ) : null}
        {query.isLoading ? (
          <PlannerLoading />
        ) : query.error ? (
          <View style={s.savedSection}>
            <PlannerNotice copy="loadFailed" warning />
            <PlannerButton
              copy="reload"
              disabled={query.isFetching}
              onPress={() => void query.refetch()}
            />
          </View>
        ) : groups && query.data?.length ? (
          groupOrder.map((key) =>
            groups[key].length ? (
              <View
                key={key}
                testID={'trip-group-' + key}
                style={s.savedSection}
              >
                <View style={s.sectionHeading}>
                  <PlannerText role="section">{tp(groupCopy[key])}</PlannerText>
                  <View style={[s.count, { backgroundColor: color.selected }]}>
                    <PlannerText role="labelSmall">
                      {new Intl.NumberFormat(getLocale()).format(
                        groups[key].length,
                      )}
                    </PlannerText>
                  </View>
                </View>
                {groups[key].map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    today={today}
                    stacked={largeText || width < 360}
                    onOpen={() => openTrip(trip)}
                    onDelete={() => askDelete(trip)}
                  />
                ))}
              </View>
            ) : null,
          )
        ) : (
          <PlannerEmpty
            copy="noTrips"
            icon="briefcase-outline"
            action={
              <PlannerButton
                copy="create"
                icon="add-outline"
                primary
                onPress={() => router.push('/new-trip')}
              />
            }
          />
        )}
        <PlannerText role="support" muted>
          {tp(guest ? 'guestNote' : 'cloudNote')}
        </PlannerText>
        {!query.isLoading && !query.error && query.data?.length ? (
          <AdBannerSlot placement="trip-list" />
        ) : null}
      </View>
      <ConfirmDialog
        visible={Boolean(deleting)}
        title={tp('deleteTrip')}
        description={tp(guest ? 'localDeleteCopy' : 'cloudDeleteCopy')}
        busy={busy}
        onClose={() => setDeleting(null)}
        actions={[
          { label: tp('cancel'), onPress: () => setDeleting(null) },
          {
            label: tp('deleteTrip'),
            variant: 'destructive',
            loading: busy,
            onPress: () => void remove(),
          },
        ]}
      >
        {deleting ? (
          <PlannerText role="item">{deleting.trip.title}</PlannerText>
        ) : null}
        {failed ? <PlannerNotice copy="deleteFailed" warning /> : null}
      </ConfirmDialog>
    </PlannerScreen>
  );
}

export default function TripListScreen() {
  const hydrated = useWebHydrated();
  const owner = useTripStore((state) => state.currentUser?.id);

  if (!hydrated)
    return (
      <PlannerScreen title={tp('trips')} root testID="planner-trip-list">
        <PlannerLoading />
      </PlannerScreen>
    );
  return <TripListPanel key={owner || 'none'} />;
}

const s = StyleSheet.create({
  page: { gap: transitSpace[8] },
  savedSection: { gap: transitSpace[4] },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: transitSpace[3],
  },
  count: {
    paddingHorizontal: transitSpace[3],
    paddingVertical: transitSpace[1],
    borderRadius: transitRadius.pill,
  },
  tripCard: {
    borderRadius: transitRadius.card,
    borderWidth: numberToken('primitive.border.hairline'),
    flexDirection: 'row',
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  tripOpen: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[4],
    padding: transitSpace[4],
  },
  countdown: {
    alignSelf: 'flex-start',
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[1] / 2,
    borderRadius: transitRadius.pill,
  },
  countdownText: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
  placeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[1],
  },
  stackedHeading: { flexDirection: 'column' },
  dateBadge: {
    minWidth: transitSpace[16],
    minHeight: transitSpace[16],
    padding: transitSpace[2],
    borderRadius: transitRadius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNumber: {
    fontSize: transitType.title.fontSize,
    lineHeight: transitType.title.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tripSummary: { flex: 1, minWidth: 0, gap: transitSpace[1] },
  destinationCopy: { flex: 1, minWidth: 0 },
});
