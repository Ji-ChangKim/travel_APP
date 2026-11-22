import { useLocale } from '@/features/localization/localeState';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { plannerTripSchema } from '@wherego/validation';
import { useTripStore } from '@/stores/useTripStore';
import {
  useScheduleExitGuard,
  completeFormExit,
} from '@/features/workspace/schedule/ui/scheduleExitGuard';
import { tp } from '@/features/localization/plannerCopy';
import { transitSpace } from '@/constants/transitTheme';
import { beginPlanner } from '../manager/plannerStore';
import {
  RegionSheet,
  PeriodSheet,
  type RegionValues,
  type PeriodValues,
} from './PlannerSheets';
import {
  PlannerButton,
  PlannerInput,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';
import { PlannerChoiceRow } from './PlannerComposition';
import copy from './entryLayoutCopy.json';

function CreateTripPanel() {
  const c = copy[useLocale()];
  const user = useTripStore((state) => state.currentUser);
  const router = useRouter();
  const params = useLocalSearchParams<{ importPlace?: string }>();
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState<RegionValues | null>(null);
  const [period, setPeriod] = useState<PeriodValues>({
    dateMode: 'undated',
    dayCount: 3,
    startDate: '',
    endDate: '',
  });
  const [sheet, setSheet] = useState<'region' | 'period' | null>(null);
  const [error, setError] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const dirty =
    !discarded &&
    Boolean(
      title || region || period.dateMode !== 'undated' || period.dayCount !== 3,
    );
  const discard = useCallback(() => setDiscarded(true), []);
  useScheduleExitGuard(
    {
      kind: 'trip',
      id: 'planner-create',
      values: { title, region, period, _authUnsaved: dirty ? 'true' : 'false' },
    },
    false,
    discard,
  );
  function create() {
    const input = plannerTripSchema.safeParse({ title, ...region, ...period });
    if (!input.success || !user) {
      setError(true);
      return;
    }
    const id = beginPlanner(user.id, user.nickname, input.data);
    setDiscarded(true);
    completeFormExit(() =>
      router.replace({
        pathname: '/trips/[id]',
        params: {
          id,
          ...(params.importPlace ? { importPlace: params.importPlace } : {}),
        },
      }),
    );
  }
  return (
    <PlannerScreen
      title={tp('create')}
      testID="planner-create"
      contentStyle={s.page}
      footer={
        <PlannerButton
          copy="continue"
          primary
          onPress={create}
          disabled={!user}
        />
      }
    >
      <View style={s.heading}>
        <PlannerText role="title">{c.createTitle}</PlannerText>
        <PlannerText role="support" muted>
          {c.createDescription}
        </PlannerText>
      </View>
      <View testID="planner-create-fields" style={s.fields}>
        <PlannerInput
          label={tp('title')}
          value={title}
          onChangeText={setTitle}
          placeholder={tp('inputTitle')}
        />
        <PlannerChoiceRow
          label={tp('region')}
          value={
            region ? `${region.country} · ${region.city}` : tp('chooseRegion')
          }
          icon="location-outline"
          onPress={() => setSheet('region')}
        />
        <PlannerChoiceRow
          label={tp('dates')}
          value={
            period.dateMode === 'undated'
              ? tp('dateUnknown')
              : `${period.startDate} — ${period.endDate}`
          }
          description={tp('dayCount', period.dayCount)}
          icon="calendar-outline"
          onPress={() => setSheet('period')}
        />
      </View>
      <PlannerNotice>{c.createNote}</PlannerNotice>
      {error ? <PlannerNotice copy="validation" warning /> : null}
      <RegionSheet
        visible={sheet === 'region'}
        initial={
          region || {
            country: '',
            city: '',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }
        }
        onClose={() => setSheet(null)}
        onConfirm={setRegion}
      />
      <PeriodSheet
        visible={sheet === 'period'}
        initial={period}
        onClose={() => setSheet(null)}
        onConfirm={setPeriod}
      />
    </PlannerScreen>
  );
}

const s = StyleSheet.create({
  page: { gap: transitSpace[8] },
  heading: { gap: transitSpace[2] },
  fields: { gap: transitSpace[8] },
});

export default function CreateTripScreen() {
  const owner = useTripStore((state) => state.currentUser?.id);
  return <CreateTripPanel key={owner || 'none'} />;
}
