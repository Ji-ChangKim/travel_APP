import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { WorkspaceDay, WorkspaceSnapshot } from '@wherego/domain';
import { destinationForDay, tripDestinations } from '@wherego/domain';
import AppText from '@/components/ui/AppText';
import ActionSheet from '@/components/ui/ActionSheet';
import {
  transitSpace,
  colorToken,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { cityKeyFor } from '../model/cityCatalog';
import { tripCountdown } from '../model/tripGroups';
import { selectPlannerInitialDay } from '../model/plannerToday';
import { PlannerButton, PlannerNotice, PlannerText } from './PlannerUi';
import copy from './tripOverviewCopy.json';

const topics = ['guide', 'flight', 'stay', 'sights', 'food'] as const;
type SummaryProps = {
  snapshot: WorkspaceSnapshot;
  day: WorkspaceDay;
  editable: boolean;
  guest: boolean;
  tripId: string;
  onEdit: () => void;
  onAdd: () => void;
  onImport: () => void;
};

export default function TripOverviewSummary({
  snapshot,
  day,
  editable,
  guest,
  tripId,
  onEdit,
  onAdd,
  onImport,
}: SummaryProps) {
  const labels = copy[useLocale()];
  const { color } = useTransitTheme();
  const router = useRouter();
  const [guide, setGuide] = useState(false);
  const [failed, setFailed] = useState(false);
  const [externalTerm, setExternalTerm] = useState('');
  const { trip } = snapshot;
  const destination = destinationForDay(snapshot, day.id);
  const cityKey = cityKeyFor(destination.city);
  const today = selectPlannerInitialDay(snapshot, new Date()).localToday;
  const countdown = today ? tripCountdown(trip, today) : null;
  const countdownLabel =
    countdown?.kind === 'before'
      ? tp('dDay', countdown.days)
      : countdown
        ? tp(countdown.kind === 'today' ? 'departToday' : 'travelling')
        : '';
  const period =
    trip.dateMode === 'undated'
      ? tp('dateUnknown')
      : [trip.startDate, trip.endDate].filter(Boolean).join(' – ');

  function findPlaces(term: string) {
    setGuide(false);
    setFailed(false);
    const query = [term, destination.city, destination.country]
      .filter(Boolean)
      .join(' ')
      .slice(0, 100);
    if (!guest) {
      router.push({
        pathname: '/planner/places',
        params: { tripId, dayId: day.id, query },
      });
      return;
    }
    setExternalTerm(term);
  }
  function openExternalSearch() {
    setFailed(false);
    const query = [externalTerm, destination.city, destination.country].join(
      ' ',
    );
    void Linking.openURL(
      'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(query),
    ).catch(() => setFailed(true));
  }

  return (
    <>
      <View testID="trip-overview-hero" style={s.hero}>
        <AppText
          testID="screen-title"
          accessibilityRole="header"
          style={s.title}
        >
          {trip.title}
        </AppText>
        {countdownLabel ? (
          <AppText style={s.countdown}>{countdownLabel}</AppText>
        ) : null}
        <View style={s.meta}>
          <AppText style={s.period}>{period}</AppText>
          {editable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tp('editBasics')}
              onPress={onEdit}
              style={s.action}
            >
              <AppText style={s.actionText}>{labels.edit}</AppText>
            </Pressable>
          ) : null}
          {editable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={labels.addCity}
              onPress={onAdd}
              style={s.action}
            >
              <Ionicons name="add" size={16} color="white" />
              <AppText style={s.actionText}>{labels.addCity}</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View
        testID="trip-overview-categories"
        style={[
          s.strip,
          { borderColor: color.border, backgroundColor: color.surface },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.topics}
        >
          {(guest ? topics.slice(0, 1) : topics).map((topic) => (
            <Pressable
              key={topic}
              accessibilityRole="button"
              onPress={() =>
                topic === 'guide'
                  ? setGuide(true)
                  : findPlaces(labels.queries[topic])
              }
              style={({ pressed }) => [
                s.topic,
                { backgroundColor: pressed ? color.muted : color.surface },
              ]}
            >
              <AppText style={[s.topicText, { color: color.text }]}>
                {labels[topic]}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ActionSheet
        visible={Boolean(externalTerm)}
        onClose={() => setExternalTerm('')}
        title={[
          tp('dayLabel', day.dayNumber),
          destination.city,
          externalTerm,
        ].join(' · ')}
      >
        {editable ? <PlannerText>{labels.returnWithLink}</PlannerText> : null}
        <PlannerButton
          label={labels.searchMaps}
          icon="open-outline"
          onPress={openExternalSearch}
        />
        {editable ? (
          <PlannerButton
            label={labels.importHere}
            icon="link-outline"
            onPress={() => {
              setExternalTerm('');
              onImport();
            }}
          />
        ) : null}
        {failed ? (
          <PlannerNotice warning>{labels.openFailed}</PlannerNotice>
        ) : null}
      </ActionSheet>
      <ActionSheet
        visible={guide}
        onClose={() => setGuide(false)}
        title={labels.guide}
      >
        <PlannerText role="title">{destination.city}</PlannerText>
        <PlannerText>
          {[destination.country, destination.timezone]
            .filter(Boolean)
            .join(' · ')}
        </PlannerText>
        <PlannerText>{period}</PlannerText>
        {cityKey ? (
          <PlannerButton
            label={labels.guideLink}
            onPress={() => {
              setGuide(false);
              router.push({
                pathname: '/destinations/[key]',
                params: { key: cityKey },
              });
            }}
          />
        ) : null}
        <PlannerButton
          label={labels.guideSearch}
          onPress={() => findPlaces(labels.guideQuery)}
        />
      </ActionSheet>
    </>
  );
}

export function TripOverviewHeaderRow({
  trip,
  onMap,
}: {
  trip: WorkspaceSnapshot['trip'];
  onMap: () => void;
}) {
  return (
    <View style={s.topLine}>
      <AppText style={s.kicker}>
        {trip.destinations?.length
          ? tripDestinations(trip)
              .map((item) => item.city)
              .join(' · ')
          : [trip.country, trip.city].filter(Boolean).join(' · ')}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tp('map')}
        onPress={onMap}
        style={s.mapButton}
      >
        <Ionicons name="map-outline" size={22} color="white" />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: colorToken('component.tripOverview.background'),
    paddingHorizontal: transitSpace[4],
    paddingBottom: transitSpace[2],
    alignItems: 'flex-start',
  },
  topLine: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    flex: 1,
    color: 'white',
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
  title: {
    color: 'white',
    textAlign: 'left',
    maxWidth: '100%',
    fontSize: transitType.title.fontSize,
    lineHeight: transitType.title.lineHeight,
    fontWeight: '700',
    marginTop: transitSpace[2],
  },
  countdown: {
    color: 'white',
    fontSize: transitType.section.fontSize,
    lineHeight: transitType.section.lineHeight,
    fontWeight: '700',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: transitSpace[2],
  },
  period: {
    color: 'white',
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: transitSpace[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    color: 'white',
    fontWeight: '700',
    fontSize: transitType.support.fontSize,
  },
  strip: { borderBottomWidth: 1 },
  topics: { paddingHorizontal: transitSpace[2] },
  topic: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: transitSpace[2],
    justifyContent: 'center',
    alignItems: 'center',
  },
  topicText: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
});
