import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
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
import { removePlannerTrip } from '../manager/plannerRepository';
import { tripPeriodText } from '../model/plannerDraft';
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
          <AppText style={[s.dateNumber, { color: color.primary }]}>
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
          <AppText style={[s.dateNumber, { color: color.primary }]}>
            {new Intl.NumberFormat(getLocale()).format(count)}
          </AppText>
        </>
      ) : (
        <Ionicons
          accessible={false}
          name="calendar-outline"
          size={numberToken('primitive.dimension.iconLarge')}
          color={color.primary}
        />
      )}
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
  return (
    <PlannerScreen title={tp('trips')} root testID="planner-trip-list">
      <View style={s.page}>
        <View style={s.introduction}>
          <PlannerText role="title">{c.introTitle}</PlannerText>
          <PlannerText muted>{c.introDescription}</PlannerText>
        </View>
        <View style={[s.hero, { backgroundColor: color.primary }]}>
          <Ionicons
            accessible={false}
            name="map-outline"
            size={numberToken('primitive.dimension.iconLarge')}
            color={color.onPrimary}
          />
          <View style={s.heroCopy}>
            <AppText
              accessibilityRole="header"
              style={[s.heroTitle, { color: color.onPrimary }]}
            >
              {c.heroTitle}
            </AppText>
            <AppText style={[s.heroDescription, { color: color.onPrimary }]}>
              {c.heroDescription}
            </AppText>
          </View>
          <View style={s.heroAction}>
            <PlannerButton
              copy="create"
              icon="add-outline"
              onPress={() => router.push('/new-trip')}
            />
          </View>
        </View>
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
        <View style={s.savedSection}>
          <View style={s.sectionHeading}>
            <PlannerText role="section">{c.savedTrips}</PlannerText>
            {query.data && !query.error ? (
              <View style={[s.count, { backgroundColor: color.selected }]}>
                <PlannerText role="labelSmall">
                  {new Intl.NumberFormat(getLocale()).format(query.data.length)}
                </PlannerText>
              </View>
            ) : null}
          </View>
          {query.isLoading ? (
            <PlannerLoading />
          ) : query.error ? (
            <PlannerNotice copy="loadFailed" warning />
          ) : query.data?.length ? (
            query.data.map((trip) => (
              <View
                key={trip.id}
                style={[
                  s.tripCard,
                  { backgroundColor: color.muted, borderColor: color.border },
                ]}
              >
                <View
                  style={[
                    s.tripHeading,
                    (largeText || width < 360) && s.stackedHeading,
                  ]}
                >
                  <TripDateBadge trip={trip} />
                  <View
                    style={[
                      s.tripSummary,
                      (largeText || width < 360) && s.stackedSummary,
                    ]}
                  >
                    <PlannerText role="item">{trip.title}</PlannerText>
                    <PlannerText role="support" muted>
                      {tripPeriodText(trip, getLocale()) ||
                        (Number.isInteger(trip.dayCount) &&
                        (trip.dayCount ?? 0) > 0
                          ? tp('dayCount', trip.dayCount)
                          : c.dateUnset)}
                    </PlannerText>
                    <View style={s.privateLabel}>
                      <Ionicons
                        accessible={false}
                        name="lock-closed-outline"
                        size={numberToken('primitive.dimension.iconSmall')}
                        color={color.secondary}
                      />
                      <PlannerText role="caption" muted>
                        {tp('private')}
                      </PlannerText>
                    </View>
                  </View>
                </View>
                <View
                  style={[s.tripDestination, { borderColor: color.border }]}
                >
                  <Ionicons
                    accessible={false}
                    name="location-outline"
                    size={numberToken('primitive.dimension.icon')}
                    color={color.primary}
                  />
                  <View style={s.destinationCopy}>
                    <PlannerText role="support">
                      {[trip.country, trip.city].filter(Boolean).join(' · ')}
                    </PlannerText>
                  </View>
                </View>
                <View style={s.tripActions}>
                  <View style={s.openAction}>
                    <PlannerButton
                      copy="viewTrip"
                      icon="arrow-forward-outline"
                      onPress={() =>
                        router.push({
                          pathname: '/trips/[id]',
                          params: { id: trip.id },
                        })
                      }
                    />
                  </View>
                  <PlannerButton
                    copy="deleteTrip"
                    quiet
                    onPress={() => {
                      setDeleting({ trip, key: Crypto.randomUUID() });
                      setFailed(false);
                    }}
                  />
                </View>
              </View>
            ))
          ) : (
            <PlannerEmpty copy="noTrips" />
          )}
          <PlannerButton
            copy="reload"
            quiet
            disabled={query.isFetching}
            onPress={() => void query.refetch()}
          />
        </View>
        <PlannerText role="support" muted>
          {tp(guest ? 'guestNote' : 'cloudNote')}
        </PlannerText>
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
  const owner = useTripStore((state) => state.currentUser?.id);
  return <TripListPanel key={owner || 'none'} />;
}

const s = StyleSheet.create({
  page: { gap: transitSpace[8] },
  introduction: { gap: transitSpace[3] },
  hero: {
    padding: transitSpace[5],
    borderRadius: transitRadius.card,
    gap: transitSpace[4],
  },
  heroCopy: { gap: transitSpace[2] },
  heroTitle: {
    fontSize: transitType.section.fontSize,
    lineHeight: transitType.section.lineHeight,
    fontWeight: '700',
  },
  heroDescription: {
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
  heroAction: { alignSelf: 'flex-start', maxWidth: '100%' },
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
    padding: transitSpace[4],
    borderRadius: transitRadius.card,
    borderWidth: numberToken('primitive.border.hairline'),
    gap: transitSpace[4],
  },
  tripHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[4],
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
  stackedSummary: { flex: 0, alignSelf: 'stretch' },
  privateLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: transitSpace[1],
  },
  tripDestination: {
    borderTopWidth: numberToken('primitive.border.hairline'),
    paddingTop: transitSpace[4],
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
  },
  destinationCopy: { flex: 1, minWidth: 0 },
  tripActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: transitSpace[2],
  },
  openAction: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
});
