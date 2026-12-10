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
import { trackKpiEvent } from '@/services/kpiService';
import { formatPeriodSummary } from '../model/plannerDraft';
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
} from './PlannerUi';
import { PlannerChoiceRow } from './PlannerComposition';
import returnedCopy from './returnedTripCopy.json';
import { localToday } from '../model/tripGroups';

const defaultTitles = { ko: '나의 여행', en: 'My Trip', ja: '私の旅行' };

function previousDay(day: string) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function CreateTripPanel() {
  const locale = useLocale();
  const defaultTitle = defaultTitles[locale];
  const user = useTripStore((state) => state.currentUser);
  const router = useRouter();
  const params = useLocalSearchParams<{
    importPlace?: string;
    returned?: string;
  }>();
  const returned = params.returned === '1';
  const member = Boolean(user && user.authProvider !== 'guest');
  const history = returnedCopy[locale];
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState<RegionValues | null>(null);
  const [period, setPeriod] = useState<PeriodValues>({
    dateMode: returned ? 'fixed' : 'undated',
    dayCount: 3,
    startDate: '',
    endDate: '',
  });
  const [sheet, setSheet] = useState<'region' | 'period' | null>(null);
  const [error, setError] = useState<'input' | 'date' | null>(null);
  const [discarded, setDiscarded] = useState(false);
  const dirty =
    !discarded &&
    Boolean(
      title ||
      region ||
      period.startDate ||
      period.endDate ||
      (!returned && period.dateMode !== 'undated') ||
      period.dayCount !== 3,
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
    const input = plannerTripSchema.safeParse({
      title: title.trim() || defaultTitle,
      ...region,
      ...period,
    });
    if (returned && (!member || !user)) return;
    if (
      returned &&
      (!period.endDate ||
        period.dateMode !== 'fixed' ||
        period.endDate >= localToday())
    ) {
      setError('date');
      return;
    }
    if (!input.success || !user) {
      setError('input');
      return;
    }
    const id = beginPlanner(user.id, user.nickname, input.data);
    trackKpiEvent('trip_create', {
      dateMode: input.data.dateMode,
      dayCount: input.data.dayCount,
    });
    setDiscarded(true);
    completeFormExit(() =>
      router.replace({
        pathname: '/trips/[id]',
        params: {
          id,
          ...(returned ? { returned: '1' } : {}),
          ...(params.importPlace ? { importPlace: params.importPlace } : {}),
        },
      }),
    );
  }
  if (returned && !member)
    return (
      <PlannerScreen title={history.register} testID="returned-trip-login">
        <PlannerNotice>{history.loginNotice}</PlannerNotice>
        <PlannerButton
          label={history.login}
          primary
          onPress={() =>
            router.push({
              pathname: '/login',
              params: { next: 'returned-trip' },
            })
          }
        />
      </PlannerScreen>
    );
  return (
    <PlannerScreen
      title={returned ? history.register : tp('create')}
      testID="planner-create"
      contentStyle={s.page}
      footer={
        <PlannerButton
          copy="createAndAddPlaces"
          label={returned ? history.review : undefined}
          primary
          onPress={create}
          disabled={!user}
        />
      }
    >
      <View testID="planner-create-fields" style={s.fields}>
        <PlannerInput
          label={tp('title')}
          value={title}
          onChangeText={setTitle}
          placeholder={defaultTitle}
        />
        <PlannerChoiceRow
          label={returned ? history.where : tp('createWhere')}
          value={
            region ? `${region.country} · ${region.city}` : tp('chooseRegion')
          }
          icon="location-outline"
          onPress={() => setSheet('region')}
        />
        <PlannerChoiceRow
          label={returned ? history.date : tp('createWhen')}
          value={
            returned && !period.startDate
              ? history.dateHint
              : period.dateMode === 'undated'
                ? tp('dateUnknown')
                : `${period.startDate} – ${period.endDate}`
          }
          description={
            returned
              ? undefined
              : formatPeriodSummary(period, locale) ||
                tp('dayCount', period.dayCount)
          }
          icon="calendar-outline"
          onPress={() => setSheet('period')}
        />
      </View>
      {error === 'date' ? (
        <PlannerNotice warning>{history.invalidDate}</PlannerNotice>
      ) : null}
      {error === 'input' ? <PlannerNotice copy="validation" warning /> : null}
      <RegionSheet
        visible={sheet === 'region'}
        initial={
          region || {
            country: '',
            city: '',
            timezone: '',
          }
        }
        onClose={() => setSheet(null)}
        onConfirm={setRegion}
      />
      <PeriodSheet
        visible={sheet === 'period'}
        fixedOnly={returned}
        maximumDate={returned ? previousDay(localToday()) : undefined}
        initial={period}
        onClose={() => setSheet(null)}
        onConfirm={(next) => {
          setPeriod(next);
          setError(null);
        }}
      />
    </PlannerScreen>
  );
}

const s = StyleSheet.create({
  page: { gap: transitSpace[8] },
  fields: { gap: transitSpace[8] },
});

export default function CreateTripScreen() {
  const owner = useTripStore((state) => state.currentUser?.id);
  return <CreateTripPanel key={owner || 'none'} />;
}
