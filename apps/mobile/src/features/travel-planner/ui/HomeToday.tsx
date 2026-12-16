import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { PersistedTrip } from '@wherego/domain';
import AppText from '@/components/ui/AppText';
import {
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { workspaceQueryOptions } from '@/features/workspace/shared/manager/tripQueries';
import { todayPlan } from '../model/homeToday';
import { routeDirectionsUrl } from '../model/routeDirections';
import { trackKpiEvent } from '@/services/kpiService';
import { PlannerButton, PlannerNotice } from './PlannerUi';

const shownVisits = 3;

// 홈 맨 위 '여행 중' 카드. 여행 한 건을 불러와 여행지 날짜 기준 오늘 DAY가 있을 때만 그린다.
// 불러오기 실패·기간 밖이면 아무것도 그리지 않는다(홈의 나머지는 그대로 쓸 수 있다).
export default function HomeToday({
  owner,
  trip,
  onOpen,
}: {
  owner: string;
  trip: PersistedTrip;
  onOpen: () => void;
}) {
  useLocale();
  const { color } = useTransitTheme();
  const [openFailed, setOpenFailed] = useState(false);
  const workspace = useQuery({
    ...workspaceQueryOptions(owner, trip.id),
    enabled: Boolean(owner),
    networkMode: 'always',
  });
  const plan = workspace.data ? todayPlan(workspace.data, new Date()) : null;
  if (!plan) return null;
  const directions = routeDirectionsUrl(plan.visits);
  const more = plan.visits.length - shownVisits;
  return (
    <View
      testID="home-today"
      style={[s.card, { backgroundColor: color.inverse }]}
    >
      <View style={[s.chip, { backgroundColor: color.primary }]}>
        <AppText style={[s.chipText, { color: color.onPrimary }]}>
          {tp('todayDay', `${plan.day.dayNumber}/${plan.totalDays}`)}
        </AppText>
      </View>
      <AppText
        accessibilityRole="header"
        style={[s.title, { color: color.onInverse }]}
      >
        {plan.day.planTitle || workspace.data!.trip.title}
      </AppText>
      {plan.visits.length ? (
        <View style={s.list}>
          {plan.visits.slice(0, shownVisits).map((visit, index) => (
            <View key={visit.id} style={s.visit}>
              <View
                accessible={false}
                style={[s.number, { borderColor: color.onInverse }]}
              >
                <AppText style={[s.numberText, { color: color.onInverse }]}>
                  {index + 1}
                </AppText>
              </View>
              <AppText
                numberOfLines={1}
                style={[s.visitText, { color: color.onInverse }]}
              >
                {visit.title}
              </AppText>
            </View>
          ))}
          {more > 0 ? (
            <AppText style={[s.more, { color: color.onInverse }]}>
              {tp('morePlaces', more)}
            </AppText>
          ) : null}
        </View>
      ) : (
        <AppText style={[s.more, { color: color.onInverse }]}>
          {tp('todayEmpty')}
        </AppText>
      )}
      <View style={s.actions}>
        <PlannerButton copy="todayOpen" primary onPress={onOpen} />
        {directions ? (
          <PlannerButton
            copy="routeDirections"
            icon="navigate-outline"
            onPress={() => {
              setOpenFailed(false);
              trackKpiEvent('today_directions_open');
              void Linking.openURL(directions).catch(() => setOpenFailed(true));
            }}
          />
        ) : null}
      </View>
      {openFailed ? <PlannerNotice copy="mapsOpenFailed" warning /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    padding: transitSpace[4],
    borderRadius: transitRadius.card,
    gap: transitSpace[2],
  },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[2],
    borderRadius: transitRadius.pill,
  },
  chipText: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
  title: {
    fontSize: transitType.section.fontSize,
    lineHeight: transitType.section.lineHeight,
    fontWeight: '700',
  },
  list: { gap: transitSpace[2] },
  visit: { flexDirection: 'row', alignItems: 'center', gap: transitSpace[2] },
  number: {
    width: transitSpace[6],
    height: transitSpace[6],
    borderRadius: transitRadius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    fontSize: transitType.caption.fontSize,
    lineHeight: transitType.caption.lineHeight,
    fontWeight: '700',
  },
  visitText: {
    flex: 1,
    minWidth: 0,
    fontSize: transitType.body.fontSize,
    lineHeight: transitType.body.lineHeight,
  },
  more: {
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
  actions: { gap: transitSpace[2], marginTop: transitSpace[2] },
});
