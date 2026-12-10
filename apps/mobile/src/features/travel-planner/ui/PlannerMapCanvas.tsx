import { PlannerNotice } from './PlannerUi';
import type { WorkspaceSchedule } from '@wherego/domain';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTransitTheme } from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import copy from './mapLayoutCopy.json';

export type PlannerMapProps = {
  visits: WorkspaceSchedule[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMapPress?: () => void;
  fill?: boolean;
  compact?: boolean;
};

export default function PlannerMapCanvas({ fill = false }: PlannerMapProps) {
  const { color } = useTransitTheme();
  const c = copy[useLocale()];
  return (
    <View
      testID="planner-map-web-fallback"
      style={[s.fallback, fill && s.fill, { backgroundColor: color.muted }]}
    >
      <Ionicons
        accessible={false}
        name="map-outline"
        size={48}
        color={color.primary}
      />
      <PlannerNotice>{c.webMap}</PlannerNotice>
    </View>
  );
}

const s = StyleSheet.create({
  fallback: {
    minHeight: 320,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 16,
  },
  fill: { flex: 1, minHeight: 240 },
});
