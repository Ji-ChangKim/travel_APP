import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { TravelLeg, WorkspaceSchedule } from '@wherego/domain';
import AppText from '@/components/ui/AppText';
import { useAppAccessibility } from '@/features/accessibility/appAccessibility';
import { useLocale } from '@/features/localization/localeState';
import { t } from '@/features/localization/translate';
import { tp } from '@/features/localization/plannerCopy';
import {
  numberToken,
  colorToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  PlannerButton,
  PlannerNotice,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import { routeDirectionsUrl } from '../model/routeDirections';
import transitCopy from './transitCopy.json';
import copy from './visitTimelineCopy.json';

type TimelineProps = {
  visits: WorkspaceSchedule[];
  legs?: TravelLeg[];
  editable: boolean;
  onDetail: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
  onTransit: (from: string, to: string) => void;
};

export default function VisitTimeline({
  visits,
  legs,
  editable,
  onDetail,
  onMove,
  onRemove,
  onTransit,
}: TimelineProps) {
  const { color } = useTransitTheme();
  const { fontScale, largeText } = useAppAccessibility();
  const language = useLocale();
  const [actionsId, setActionsId] = useState<string | null>(null);
  const markerSize = Math.max(
    numberToken('component.marker.size'),
    transitType.labelSmall.lineHeight * fontScale + transitSpace[2],
  );
  return (
    <View testID="planner-visit-timeline">
      {visits.map((visit, index) => {
        const next = visits[index + 1];
        const leg = next
          ? legs?.find(
              (item) =>
                item.dayId === visit.dayId &&
                item.fromScheduleId === visit.id &&
                item.toScheduleId === next.id,
            )
          : undefined;
        const open = editable && actionsId === visit.id;
        const stay =
          visit.durationMinutes == null
            ? null
            : tp('minutes', visit.durationMinutes);
        return (
          <View key={visit.id} testID="planner-visit-row" style={s.row}>
            <View style={[s.rail, { width: markerSize }]}>
              <View
                style={[
                  s.marker,
                  {
                    minHeight: markerSize,
                    minWidth: markerSize,
                    backgroundColor: colorToken('primitive.color.teal.600'),
                  },
                ]}
              >
                <AppText style={[s.ordinal, { color: '#ffffff' }]}>
                  {index + 1}
                </AppText>
              </View>
              {next ? (
                <View style={[s.line, { backgroundColor: color.border }]} />
              ) : null}
            </View>
            <View style={s.body}>
              <View style={[s.visit, largeText && s.largeVisit]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tp('detail')}
                  accessibilityHint={[
                    visit.title,
                    visit.address,
                    visit.timeSlot,
                    stay && tp('stay') + ' ' + stay,
                    visit.memo,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onPress={() => onDetail(visit.id)}
                  style={({ pressed }) => [
                    s.detail,
                    largeText ? s.largeDetail : s.fillDetail,
                    {
                      backgroundColor: pressed ? color.selected : color.surface,
                    },
                  ]}
                >
                  {visit.timeSlot ? (
                    <PlannerText role="labelSmall">
                      {visit.timeSlot}
                    </PlannerText>
                  ) : null}
                  <PlannerText role="item">{visit.title}</PlannerText>
                  {visit.address ? (
                    <PlannerText role="support" muted>
                      {visit.address}
                    </PlannerText>
                  ) : null}
                  {stay ? (
                    <View style={s.meta}>
                      <Ionicons
                        accessible={false}
                        name="time-outline"
                        size={numberToken('primitive.dimension.iconSmall')}
                        color={color.secondary}
                      />
                      <View style={s.metaText}>
                        <PlannerText role="support" muted>
                          {tp('stay')} · {stay}
                        </PlannerText>
                      </View>
                    </View>
                  ) : null}
                  {visit.memo ? (
                    <PlannerText role="support">{visit.memo}</PlannerText>
                  ) : null}
                </Pressable>
                {editable ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      copy[language].actions + ' · ' + visit.title
                    }
                    accessibilityState={{ expanded: open }}
                    onPress={() => setActionsId(open ? null : visit.id)}
                    style={({ pressed }) => [
                      s.more,
                      largeText && s.largeMore,
                      {
                        backgroundColor:
                          open || pressed ? color.selected : color.surface,
                      },
                    ]}
                  >
                    <Ionicons
                      accessible={false}
                      name="ellipsis-horizontal"
                      size={numberToken('primitive.dimension.icon')}
                      color={color.secondary}
                    />
                  </Pressable>
                ) : null}
              </View>
              {open ? (
                <View style={[plannerUi.row, s.actions]}>
                  {next && visit.location && next.location && !leg ? (
                    <PlannerButton
                      label={copy[language].addTransit}
                      onPress={() => onTransit(visit.id, next.id)}
                    />
                  ) : null}
                  <PlannerButton
                    copy="moveUp"
                    disabled={index === 0}
                    onPress={() => onMove(visit.id, -1)}
                  />
                  <PlannerButton
                    copy="moveDown"
                    disabled={!next}
                    onPress={() => onMove(visit.id, 1)}
                  />
                  <PlannerButton
                    copy="removeVisit"
                    danger
                    onPress={() => onRemove(visit.id)}
                  />
                </View>
              ) : null}
              {next ? (
                <TransitLine
                  leg={leg}
                  from={visit}
                  to={next}
                  onOpen={
                    editable ? () => onTransit(visit.id, next.id) : undefined
                  }
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function TransitLine({
  leg,
  from,
  to,
  onOpen,
}: {
  leg?: TravelLeg;
  from: WorkspaceSchedule;
  to: WorkspaceSchedule;
  onOpen?: () => void;
}) {
  const { color } = useTransitTheme();
  const language = useLocale();
  const c = transitCopy[language];
  const labels = copy[language];
  const [failedUrl, setFailedUrl] = useState('');
  const directions = routeDirectionsUrl(
    [from, to],
    leg
      ? ({ WALK: 'walking', TRANSIT: 'transit', DRIVE: 'driving' } as const)[
          leg.mode
        ]
      : null,
  );
  const review = leg?.review;
  const status = tp(
    review?.status === 'sourceChecked'
      ? 'sourceChecked'
      : review?.status === 'needsRecheck'
        ? 'needsRecheck'
        : 'sourceUnchecked',
  );
  const mode = leg
    ? { WALK: c.walk, TRANSIT: c.transit, DRIVE: t('자동차') }[leg.mode]
    : undefined;
  const text = [
    mode,
    review?.travelMinutes != null
      ? tp('minutes', review.travelMinutes)
      : undefined,
    status,
    review?.sourceLabel,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View>
      {directions ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={labels.directions + ' · ' + to.title}
          onPress={() => {
            setFailedUrl('');
            void Linking.openURL(directions).catch(() =>
              setFailedUrl(directions),
            );
          }}
          style={({ pressed }) => [
            s.transit,
            { backgroundColor: pressed ? color.selected : color.muted },
          ]}
        >
          <Ionicons
            accessible={false}
            name="navigate-outline"
            size={numberToken('primitive.dimension.iconSmall')}
            color={color.link}
          />
          <View style={s.metaText}>
            <PlannerText role="labelSmall">{labels.directions}</PlannerText>
          </View>
          <Ionicons
            accessible={false}
            name="open-outline"
            size={numberToken('primitive.dimension.iconSmall')}
            color={color.secondary}
          />
        </Pressable>
      ) : null}
      {failedUrl && failedUrl === directions ? (
        <PlannerNotice copy="mapsOpenFailed" warning />
      ) : null}
      {leg || !directions ? (
        <Pressable
          accessibilityRole={onOpen ? 'button' : 'text'}
          accessibilityLabel={onOpen ? tp('transit') : text}
          accessibilityHint={[from.title + ' → ' + to.title, text].join(', ')}
          disabled={!onOpen}
          onPress={onOpen}
          style={({ pressed }) => [
            s.transit,
            { backgroundColor: pressed ? color.selected : color.muted },
          ]}
        >
          <Ionicons
            accessible={false}
            name={
              leg?.mode === 'WALK' ? 'walk-outline' : 'swap-vertical-outline'
            }
            size={numberToken('primitive.dimension.iconSmall')}
            color={color.secondary}
          />
          <View style={s.metaText}>
            <PlannerText role="support" muted>
              {!leg && onOpen ? labels.addTransit : text}
            </PlannerText>
          </View>
          {onOpen ? (
            <Ionicons
              accessible={false}
              name="chevron-forward"
              size={numberToken('primitive.dimension.iconSmall')}
              color={color.secondary}
            />
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: numberToken('component.timeline.gap'),
  },
  rail: { alignItems: 'center' },
  marker: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: transitRadius.pill,
  },
  ordinal: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
  line: {
    flex: 1,
    width: numberToken('component.timeline.railWidth'),
    marginVertical: transitSpace[2],
  },
  body: {
    flex: 1,
    minWidth: 0,
    paddingBottom: transitSpace[2],
    gap: transitSpace[2],
  },
  largeVisit: { flexDirection: 'column', alignItems: 'stretch' },
  largeDetail: { alignSelf: 'stretch' },
  fillDetail: { flex: 1 },
  largeMore: { alignSelf: 'flex-end' },
  visit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
  },
  detail: {
    minWidth: 0,
    minHeight: numberToken('component.button.minTarget'),
    paddingVertical: transitSpace[2],
    gap: transitSpace[2],
    borderRadius: transitRadius.small,
  },
  more: {
    minHeight: numberToken('component.button.minTarget'),
    minWidth: numberToken('component.button.minTarget'),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: transitRadius.pill,
  },
  meta: { flexDirection: 'row', gap: transitSpace[2], alignItems: 'center' },
  metaText: { flex: 1, minWidth: 0 },
  actions: { marginBottom: transitSpace[2] },
  transit: {
    minHeight: numberToken('component.button.minTarget'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[2],
    borderRadius: transitRadius.control,
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[2],
  },
});
