import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { WorkspaceDay, WorkspaceSchedule } from '@wherego/domain';
import { transitSpace, useTransitTheme } from '@/constants/transitTheme';
import { tp } from '@/features/localization/plannerCopy';
import { PlannerText } from './PlannerUi';

export default function TripOverviewDay({
  day,
  city,
  visits,
  selected,
  onSelect,
  children,
}: {
  day: WorkspaceDay;
  city?: string;
  visits: WorkspaceSchedule[];
  selected: boolean;
  onSelect: () => void;
  children?: ReactNode;
}) {
  const { color } = useTransitTheme();
  const label = tp('dayLabel', day.dayNumber);
  const date = day.tripDate || tp('dateUnknown');
  return (
    <View style={[s.section, { borderBottomColor: color.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={date}
        accessibilityState={{ selected, expanded: selected }}
        aria-expanded={selected}
        onPress={onSelect}
        style={({ pressed }) => [
          s.heading,
          { backgroundColor: pressed ? color.muted : color.surface },
        ]}
      >
        <PlannerText role="section">{label}</PlannerText>
        <PlannerText role="support" muted>
          {[date, city].filter(Boolean).join(' · ')}
        </PlannerText>
        <View style={s.spacer} />
        <Ionicons
          accessible={false}
          name={selected ? 'chevron-up' : 'chevron-down'}
          color={color.secondary}
          size={18}
        />
      </Pressable>
      {selected ? (
        children
      ) : (
        <View style={s.preview}>
          <PlannerText role="support" muted>
            {visits.length
              ? visits
                  .slice(0, 2)
                  .map((visit) => visit.title)
                  .join(' · ')
              : tp('emptyDay')}
          </PlannerText>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  section: {
    borderBottomWidth: 1,
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[2],
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: transitSpace[2],
    rowGap: transitSpace[1],
    flexWrap: 'wrap',
    minHeight: 48,
  },
  spacer: { flexGrow: 1 },
  preview: { paddingBottom: transitSpace[2] },
});
