import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import type { WorkspaceDay, WorkspaceSchedule } from '@wherego/domain';
import DesignButton from '@/components/ui/DesignButton';
import { transitRadius, useTransitTheme } from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import PlannerMapCanvas from './PlannerMapCanvas';
import TripOverviewMap from './TripOverviewMap';
import {
  PlannerButton,
  PlannerNotice,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import copy from './mapLayoutCopy.json';

export function PlannerJourneyMap({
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
    <View
      testID="planner-map-surface"
      style={[s.surface, { backgroundColor: color.muted }]}
    >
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
      <View style={[s.search, { backgroundColor: color.surface }]}>
        <PlannerButton
          copy="addSchedule"
          icon="search-outline"
          onPress={onSearch}
        />
      </View>
    </View>
  );
}

export function PlannerMapSummary({
  title,
  days,
  day,
  visits,
  selectedId,
  onDay,
  onList,
  onDetail,
}: {
  title: string;
  days: WorkspaceDay[];
  day: WorkspaceDay;
  visits: WorkspaceSchedule[];
  selectedId: string | null;
  onDay: (id: string) => void;
  onList: () => void;
  onDetail: (id: string) => void;
}) {
  const c = copy[useLocale()];
  const { color } = useTransitTheme();
  const missing = visits.filter((visit) => !visit.location).length;
  const selected = visits.find((visit) => visit.id === selectedId) || visits[0];
  return (
    <View testID="planner-map-summary" style={plannerUi.gap}>
      <View
        accessible={false}
        style={[s.handle, { backgroundColor: color.border }]}
      />
      <ScrollView horizontal contentContainerStyle={s.days}>
        {days.map((item) => (
          <DesignButton
            key={item.id}
            size="day"
            label={tp('dayLabel', item.dayNumber)}
            selected={day.id === item.id}
            onPress={() => onDay(item.id)}
          />
        ))}
      </ScrollView>
      <View style={plannerUi.between}>
        <PlannerText role="support" muted>
          {day.tripDate || tp('dateUnknown')}
        </PlannerText>
        <PlannerButton copy="days" icon="list-outline" onPress={onList} />
      </View>
      <PlannerText role="item">{title}</PlannerText>
      <PlannerText role="support" muted>
        {c.places.replace('{n}', String(visits.length))}
      </PlannerText>
      {selected ? (
        <View style={[s.selection, { borderColor: color.border }]}>
          <PlannerText role="item">{selected.title}</PlannerText>
          <PlannerText role="support" muted>
            {selected.address || tp('noAddress')}
          </PlannerText>
          <PlannerButton copy="detail" onPress={() => onDetail(selected.id)} />
        </View>
      ) : (
        <PlannerNotice copy="emptyDay" />
      )}
      {missing ? (
        <PlannerNotice>
          {c.missing.replace('{n}', String(missing))}
        </PlannerNotice>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  surface: { flex: 1, minHeight: 240 },
  search: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    borderRadius: transitRadius.control,
  },
  handle: {
    height: 4,
    width: 48,
    borderRadius: transitRadius.pill,
    alignSelf: 'center',
  },
  days: { gap: 8 },
  selection: { borderTopWidth: 1, paddingTop: 16, gap: 12 },
});
