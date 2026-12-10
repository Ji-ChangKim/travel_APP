import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View, type TextInputProps } from 'react-native';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DesignButton from '@/components/ui/DesignButton';
import { numberToken, useTransitTheme } from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import {
  PlannerButton,
  PlannerInput,
  PlannerNotice,
  PlannerText,
} from './PlannerUi';
import copy from './sheetCopy.json';
import { plannerDestinationOptions } from '../model/regionSuggestions';
import { DestinationPicker } from './DestinationPicker';
import { PlannerPeriodCalendar } from './PlannerPeriodCalendar';

type CopyKey = keyof typeof copy.ko;
type SheetErrors<T> = Partial<Record<keyof T | '_form', CopyKey>>;

export type SheetProps<T> = {
  visible: boolean;
  initial: T;
  onClose: () => void;
  onConfirm: (value: T) => void;
};

export type RegionValues = { country: string; city: string; timezone: string };
export type PeriodValues = {
  startDate: string;
  endDate: string;
  dateMode: 'fixed' | 'undated';
  dayCount: number;
};
export type ManualPlaceValues = {
  title: string;
  address: string;
  latitude: string;
  longitude: string;
};
export type VisitValues = {
  title: string;
  memo: string;
  durationMinutes: string;
  timeSlot: string;
  dayId: string;
};
export type DayConditionsValues = {
  departure: string;
  departureTime: string;
  returnPlace: string;
  returnTime: string;
  oneWay: boolean;
  walkSegmentLimitMinutes: string;
  walkDayLimitMinutes: string;
  memo: string;
};
export type RegionSheetProps = SheetProps<RegionValues> & {
  title?: string;
  choices?: RegionValues[];
};
export type PeriodSheetProps = SheetProps<PeriodValues> & {
  fixedOnly?: boolean;
  maximumDate?: string;
};
export type ManualPlaceSheetProps = SheetProps<ManualPlaceValues>;
export type VisitSheetProps = SheetProps<VisitValues> & {
  days: readonly { id: string; dayNumber: number }[];
};
export type DayConditionsSheetProps = SheetProps<DayConditionsValues>;
type PeriodDraft = Omit<PeriodValues, 'dayCount'> & { dayCount: string };

function useSheetCopy() {
  return copy[useLocale()];
}

// 화면 언어가 바뀌거나 부모가 새 객체를 전달해도 열린 입력은 유지한다.
function useSheetForm<T extends object>(visible: boolean, initial: T) {
  const [values, setValues] = useState<T>(() => ({ ...initial }));
  const [errors, setErrors] = useState<SheetErrors<T>>({});
  const [discardOpen, setDiscardOpen] = useState(false);
  const baseline = useRef(JSON.stringify(initial));
  const wasVisible = useRef(false);
  useLayoutEffect(() => {
    if (visible && !wasVisible.current) {
      baseline.current = JSON.stringify(initial);
      setValues({ ...initial });
      setErrors({});
      setDiscardOpen(false);
    }
    wasVisible.current = visible;
  }, [visible, initial]);
  function change<K extends keyof T>(key: K, value: T[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({
      ...previous,
      [key]: undefined,
      _form: undefined,
    }));
  }
  function requestClose(close: () => void) {
    if (JSON.stringify(values) === baseline.current) close();
    else setDiscardOpen(true);
  }
  function submit(
    validate: (input: T) => SheetErrors<T>,
    apply: (input: T) => void,
  ) {
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    try {
      apply(values);
    } catch {
      setErrors({ _form: 'applyError' } as SheetErrors<T>);
    }
  }
  return {
    values,
    errors,
    change,
    requestClose,
    submit,
    discardOpen,
    setDiscardOpen,
  };
}

type FormController<T extends object> = ReturnType<typeof useSheetForm<T>>;

function SheetFrame<T extends object>({
  visible,
  title,
  form,
  onClose,
  onConfirm,
  children,
}: {
  visible: boolean;
  title: string;
  form: FormController<T>;
  onClose: () => void;
  onConfirm: () => void;
  children: ReactNode;
}) {
  const c = useSheetCopy();
  return (
    <ActionSheet
      visible={visible}
      title={title}
      onClose={() => form.requestClose(onClose)}
      dismissDisabled={form.discardOpen}
    >
      {children}
      {form.errors._form ? (
        <PlannerNotice warning>{c[form.errors._form]}</PlannerNotice>
      ) : null}
      <PlannerButton label={c.confirm} primary onPress={onConfirm} />
      <PlannerButton
        label={c.cancel}
        quiet
        onPress={() => form.requestClose(onClose)}
      />
      <ConfirmDialog
        visible={visible && form.discardOpen}
        title={c.leaveTitle}
        description={c.leaveDescription}
        priority={100}
        onClose={() => form.setDiscardOpen(false)}
        actions={[
          {
            label: c.keepEditing,
            variant: 'primary',
            onPress: () => form.setDiscardOpen(false),
          },
          {
            label: c.discard,
            variant: 'danger',
            onPress: () => {
              form.setDiscardOpen(false);
              onClose();
            },
          },
        ]}
      />
    </ActionSheet>
  );
}

function Field<T extends object, K extends keyof T>({
  form,
  field,
  label,
  ...props
}: {
  form: FormController<T>;
  field: K;
  label: string;
} & Omit<TextInputProps, 'value' | 'onChangeText'>) {
  const c = useSheetCopy();
  const error = form.errors[field];
  return (
    <PlannerInput
      {...props}
      label={label}
      value={String(form.values[field])}
      onChangeText={(value) => form.change(field, value as T[K])}
      error={error ? c[error] : undefined}
    />
  );
}

function countCharacters(value: string): number {
  const normalized = value.normalize('NFC');
  if (typeof Intl.Segmenter === 'function')
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
        normalized,
      ),
    ).length;
  return Array.from(normalized).length;
}

function hasLength(value: string, minimum: number, maximum: number): boolean {
  const count = countCharacters(value.trim());
  return count >= minimum && count <= maximum;
}

function validMinutes(value: string): boolean {
  return (
    value.trim() === '' || (/^\d+$/.test(value.trim()) && Number(value) <= 1440)
  );
}

function validTime(value: string): boolean {
  return value.trim() === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

const destinationWords = {
  ko: {
    title: '목적지',
    search: '국가·도시 검색',
    empty: '검색 결과가 없어요.',
    close: '닫기',
  },
  en: {
    title: 'Destination',
    search: 'Search countries and cities',
    empty: 'No destinations found.',
    close: 'Close',
  },
  ja: {
    title: '目的地',
    search: '国・都市を検索',
    empty: '検索結果がありません。',
    close: '閉じる',
  },
};

export function RegionSheet({
  visible,
  initial,
  title,
  choices = [],
  onClose,
  onConfirm,
}: RegionSheetProps) {
  const locale = useLocale();
  const { color } = useTransitTheme();
  if (!visible) return null;
  const c = destinationWords[locale];
  return (
    <DestinationPicker
      visible
      title={title || c.title}
      placeholder={c.search}
      emptyLabel={c.empty}
      closeLabel={c.close}
      destinations={plannerDestinationOptions(locale, choices, initial)}
      onClose={onClose}
      onSelect={({ country, city, timezone }) => {
        Keyboard.dismiss();
        onConfirm({ country, city, timezone });
        onClose();
      }}
      palette={{
        surface: color.raised,
        text: color.text,
        muted: color.secondary,
        outline: color.control,
        primary: color.primary,
        selected: color.selected,
      }}
    />
  );
}

export function PeriodSheet(props: PeriodSheetProps) {
  return props.visible ? <OpenPeriodSheet {...props} /> : null;
}

function OpenPeriodSheet({
  initial,
  fixedOnly = false,
  maximumDate,
  onClose,
  onConfirm,
}: PeriodSheetProps) {
  const locale = useLocale();
  const c = useSheetCopy();
  const { color } = useTransitTheme();
  const [dateMode, selectMode] = useState<PeriodValues['dateMode']>('fixed');
  const form = useSheetForm<PeriodDraft>(true, {
    ...initial,
    dayCount: String(initial.dayCount),
  });
  function apply(next: PeriodValues) {
    onConfirm(next);
    onClose();
  }
  function confirmUndated() {
    form.submit(
      (input) => ({
        dayCount:
          /^\d+$/.test(input.dayCount.trim()) &&
          Number(input.dayCount) >= 1 &&
          Number(input.dayCount) <= 30
            ? undefined
            : 'dayCountError',
      }),
      ({ dayCount }) =>
        apply({
          dateMode: 'undated',
          startDate: '',
          endDate: '',
          dayCount: Number(dayCount),
        }),
    );
  }
  return (
    <ActionSheet
      visible
      title={c.periodTitle}
      onClose={onClose}
      showCloseButton={false}
    >
      {fixedOnly ? null : (
        <View style={s.options}>
          <DesignButton
            label={c.fixedDates}
            selected={dateMode === 'fixed'}
            onPress={() => selectMode('fixed')}
          />
          <DesignButton
            label={c.undated}
            selected={dateMode === 'undated'}
            onPress={() => selectMode('undated')}
          />
        </View>
      )}
      {dateMode === 'fixed' ? (
        <PlannerPeriodCalendar
          initialStart={initial.startDate}
          initialEnd={initial.endDate}
          maximumDate={maximumDate}
          locale={locale}
          onApply={(startDate, endDate, dayCount) =>
            apply({ dateMode: 'fixed', startDate, endDate, dayCount })
          }
          palette={{
            surface: color.raised,
            text: color.text,
            muted: color.secondary,
            outline: color.control,
            primary: color.primary,
            onPrimary: color.onPrimary,
            selected: color.selected,
            warning: color.warning,
          }}
        />
      ) : (
        <>
          <Field
            form={form}
            field="dayCount"
            label={c.dayCount}
            inputMode="numeric"
          />
          <PlannerButton label={c.confirm} primary onPress={confirmUndated} />
        </>
      )}
      <PlannerButton label={c.cancel} quiet onPress={onClose} />
    </ActionSheet>
  );
}

function validCoordinate(
  value: string,
  minimum: number,
  maximum: number,
): boolean {
  return (
    /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
    Number.isFinite(Number(value)) &&
    Number(value) >= minimum &&
    Number(value) <= maximum
  );
}

function validateManualPlace(
  input: ManualPlaceValues,
): SheetErrors<ManualPlaceValues> {
  const latitude = input.latitude.trim();
  const longitude = input.longitude.trim();
  const missingPair = Boolean(latitude) !== Boolean(longitude);
  return {
    title: hasLength(input.title, 1, 100) ? undefined : 'placeNameError',
    address:
      countCharacters(input.address.trim()) <= 300 ? undefined : 'addressError',
    latitude: missingPair
      ? 'locationPairError'
      : latitude && !validCoordinate(latitude, -90, 90)
        ? 'latitudeError'
        : undefined,
    longitude: missingPair
      ? 'locationPairError'
      : longitude && !validCoordinate(longitude, -180, 180)
        ? 'longitudeError'
        : undefined,
  };
}

export function ManualPlaceSheet({
  visible,
  initial,
  onClose,
  onConfirm,
}: ManualPlaceSheetProps) {
  const c = useSheetCopy();
  const form = useSheetForm(visible, initial);
  function confirm() {
    form.submit(validateManualPlace, (input) => {
      onConfirm({
        title: input.title.trim(),
        address: input.address.trim(),
        latitude: input.latitude.trim(),
        longitude: input.longitude.trim(),
      });
      onClose();
    });
  }
  return (
    <SheetFrame
      visible={visible}
      title={c.manualTitle}
      form={form}
      onClose={onClose}
      onConfirm={confirm}
    >
      <Field form={form} field="title" label={c.placeName} />
      <Field form={form} field="address" label={c.address} multiline />
      <Field
        form={form}
        field="latitude"
        label={c.latitude}
        inputMode="text"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        form={form}
        field="longitude"
        label={c.longitude}
        inputMode="text"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <PlannerNotice>{c.locationHelp}</PlannerNotice>
    </SheetFrame>
  );
}

export function VisitSheet({
  visible,
  initial,
  onClose,
  onConfirm,
  days,
}: VisitSheetProps) {
  const c = useSheetCopy();
  const form = useSheetForm(visible, initial);
  function validate(input: VisitValues): SheetErrors<VisitValues> {
    return {
      title: hasLength(input.title, 1, 100) ? undefined : 'placeNameError',
      memo: countCharacters(input.memo) <= 500 ? undefined : 'memoError',
      durationMinutes: validMinutes(input.durationMinutes)
        ? undefined
        : 'minutesError',
      timeSlot: validTime(input.timeSlot) ? undefined : 'timeError',
      dayId: days.some((day) => day.id === input.dayId)
        ? undefined
        : 'dayError',
    };
  }
  function confirm() {
    form.submit(validate, (input) => {
      onConfirm({
        ...input,
        title: input.title.trim(),
        durationMinutes: input.durationMinutes.trim(),
        timeSlot: input.timeSlot.trim(),
      });
      onClose();
    });
  }
  return (
    <SheetFrame
      visible={visible}
      title={c.visitTitle}
      form={form}
      onClose={onClose}
      onConfirm={confirm}
    >
      <Field form={form} field="title" label={c.placeName} />
      <PlannerText role="labelSmall">{c.visitDay}</PlannerText>
      <View style={s.options}>
        {days.map((day) => (
          <DesignButton
            key={day.id}
            label={c.day.replace('{n}', String(day.dayNumber))}
            size="day"
            selected={form.values.dayId === day.id}
            onPress={() => form.change('dayId', day.id)}
          />
        ))}
      </View>
      {form.errors.dayId ? (
        <PlannerNotice warning>{c[form.errors.dayId]}</PlannerNotice>
      ) : null}
      <Field
        form={form}
        field="durationMinutes"
        label={c.duration}
        inputMode="numeric"
      />
      <PlannerNotice>{c.durationHelp}</PlannerNotice>
      <Field
        form={form}
        field="timeSlot"
        label={c.timeSlot}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field form={form} field="memo" label={c.memo} multiline />
    </SheetFrame>
  );
}

function validateConditions(
  input: DayConditionsValues,
): SheetErrors<DayConditionsValues> {
  return {
    departure:
      countCharacters(input.departure.trim()) <= 100
        ? undefined
        : 'conditionPlaceError',
    returnPlace:
      countCharacters(input.returnPlace.trim()) <= 100
        ? undefined
        : 'conditionPlaceError',
    departureTime: validTime(input.departureTime) ? undefined : 'timeError',
    returnTime: validTime(input.returnTime) ? undefined : 'timeError',
    walkSegmentLimitMinutes: validMinutes(input.walkSegmentLimitMinutes)
      ? undefined
      : 'minutesError',
    walkDayLimitMinutes: validMinutes(input.walkDayLimitMinutes)
      ? undefined
      : 'minutesError',
    memo: countCharacters(input.memo) <= 500 ? undefined : 'memoError',
  };
}

export function DayConditionsSheet({
  visible,
  initial,
  onClose,
  onConfirm,
}: DayConditionsSheetProps) {
  const c = useSheetCopy();
  const form = useSheetForm(visible, initial);
  function confirm() {
    form.submit(validateConditions, (input) => {
      onConfirm({
        ...input,
        departure: input.departure.trim(),
        departureTime: input.departureTime.trim(),
        returnPlace: input.returnPlace.trim(),
        returnTime: input.returnTime.trim(),
        walkSegmentLimitMinutes: input.walkSegmentLimitMinutes.trim(),
        walkDayLimitMinutes: input.walkDayLimitMinutes.trim(),
      });
      onClose();
    });
  }
  return (
    <SheetFrame
      visible={visible}
      title={c.conditionsTitle}
      form={form}
      onClose={onClose}
      onConfirm={confirm}
    >
      <Field form={form} field="departure" label={c.departure} />
      <Field
        form={form}
        field="departureTime"
        label={c.departureTime}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <DesignButton
        label={c.oneWay}
        checked={form.values.oneWay}
        onPress={() => form.change('oneWay', !form.values.oneWay)}
      />
      {form.values.oneWay ? (
        <PlannerNotice>{c.oneWayHelp}</PlannerNotice>
      ) : null}
      <Field form={form} field="returnPlace" label={c.returnPlace} />
      <Field
        form={form}
        field="returnTime"
        label={c.returnTime}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        form={form}
        field="walkSegmentLimitMinutes"
        label={c.walkSegment}
        inputMode="numeric"
      />
      <Field
        form={form}
        field="walkDayLimitMinutes"
        label={c.walkDay}
        inputMode="numeric"
      />
      <PlannerNotice>{c.walkingHelp}</PlannerNotice>
      <Field form={form} field="memo" label={c.memo} multiline />
    </SheetFrame>
  );
}

const s = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: numberToken('layout.controlGap'),
  },
});
