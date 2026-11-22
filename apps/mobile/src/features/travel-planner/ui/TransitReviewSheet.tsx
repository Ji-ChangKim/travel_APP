import { useLayoutEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View, type TextInputProps } from 'react-native';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DesignButton from '@/components/ui/DesignButton';
import { numberToken } from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import {
  PlannerButton,
  PlannerCard,
  PlannerInput,
  PlannerNotice,
  PlannerText,
} from './PlannerUi';
import copy from './transitCopy.json';

export type TransitReviewValues = {
  mode: 'TRANSIT' | 'WALK';
  sourceUrl: string;
  sourceLabel: string;
  travelMinutes: string;
  walkingMinutes: string;
  waitingMinutes: string;
  transferMinutes: string;
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: string;
  checked: boolean;
  memo: string;
};

export type TransitReviewSheetProps = {
  visible: boolean;
  initial: TransitReviewValues;
  onClose: () => void;
  onConfirm: (value: TransitReviewValues) => void;
  fromTitle: string;
  toTitle: string;
};

type CopyKey = keyof typeof copy.ko;
type TextField = Exclude<keyof TransitReviewValues, 'mode' | 'checked'>;
type Errors = Partial<Record<keyof TransitReviewValues | '_form', CopyKey>>;
type FormState = {
  values: TransitReviewValues;
  errors: Errors;
  attempted: boolean;
  discardOpen: boolean;
};

function textLength(value: string): number {
  return typeof Intl.Segmenter === 'function'
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
          value,
        ),
      ).length
    : Array.from(value.normalize('NFC')).length;
}

function sourceUrl(value: string): string | null {
  const candidate = value.trim();
  if (
    !candidate ||
    textLength(candidate) > 2048 ||
    /[\u0000-\u0020\u007f]/.test(candidate)
  )
    return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' &&
      url.hostname &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function validMinutes(value: string): boolean {
  return (
    value.trim() === '' || (/^\d+$/.test(value.trim()) && Number(value) <= 1440)
  );
}

function validTime(value: string): boolean {
  return value.trim() === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

function timeInMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours! * 60 + minutes!;
}

function validateTransitReview(input: TransitReviewValues): Errors {
  const errors: Errors = {};
  if (!['TRANSIT', 'WALK'].includes(input.mode)) errors.mode = 'modeError';
  if (input.sourceUrl.trim() && !sourceUrl(input.sourceUrl))
    errors.sourceUrl = 'urlError';
  const labelLength = textLength(input.sourceLabel.trim());
  if (labelLength > 100) errors.sourceLabel = 'sourceTooLong';
  else if (input.checked && labelLength === 0)
    errors.sourceLabel = 'sourceRequired';
  for (const key of [
    'travelMinutes',
    'walkingMinutes',
    'waitingMinutes',
    'transferMinutes',
  ] as const)
    if (!validMinutes(input[key])) errors[key] = 'minutesError';
  if (!validTime(input.departureTime)) errors.departureTime = 'timeError';
  if (!validTime(input.arrivalTime)) errors.arrivalTime = 'timeError';
  const departure = input.departureTime.trim();
  const arrival = input.arrivalTime.trim();
  const offset = input.arrivalDayOffset.trim();
  if (offset && !/^[0-2]$/.test(offset))
    errors.arrivalDayOffset = 'offsetError';
  if (input.checked && (departure || arrival)) {
    if (!departure) errors.departureTime = 'timePairError';
    if (!arrival) errors.arrivalTime = 'timePairError';
    if (!offset) errors.arrivalDayOffset = 'offsetRequired';
    if (
      departure &&
      arrival &&
      /^[0-2]$/.test(offset) &&
      !errors.departureTime &&
      !errors.arrivalTime &&
      timeInMinutes(arrival) + Number(offset) * 1440 < timeInMinutes(departure)
    )
      errors.arrivalTime = 'arrivalBeforeDeparture';
  }
  if (textLength(input.memo) > 500) errors.memo = 'memoError';
  return errors;
}

function trimmedValues(input: TransitReviewValues): TransitReviewValues {
  return {
    ...input,
    sourceUrl: input.sourceUrl.trim(),
    sourceLabel: input.sourceLabel.trim(),
    travelMinutes: input.travelMinutes.trim(),
    walkingMinutes: input.walkingMinutes.trim(),
    waitingMinutes: input.waitingMinutes.trim(),
    transferMinutes: input.transferMinutes.trim(),
    departureTime: input.departureTime.trim(),
    arrivalTime: input.arrivalTime.trim(),
    arrivalDayOffset: input.arrivalDayOffset.trim(),
  };
}

export function TransitReviewSheet({
  visible,
  initial,
  onClose,
  onConfirm,
  fromTitle,
  toTitle,
}: TransitReviewSheetProps) {
  const c = copy[useLocale()];
  const [form, setForm] = useState<FormState>(() => ({
    values: { ...initial },
    errors: {},
    attempted: false,
    discardOpen: false,
  }));
  const [openingSource, setOpeningSource] = useState(false);
  const [openError, setOpenError] = useState<CopyKey | null>(null);
  const wasVisible = useRef(false);
  const active = useRef(visible);
  const baseline = useRef(JSON.stringify(initial));
  const openSequence = useRef(0);
  useLayoutEffect(() => {
    active.current = visible;
    if (visible && !wasVisible.current) {
      baseline.current = JSON.stringify(initial);
      openSequence.current += 1;
      setForm({
        values: { ...initial },
        errors: {},
        attempted: false,
        discardOpen: false,
      });
      setOpeningSource(false);
      setOpenError(null);
    }
    wasVisible.current = visible;
  }, [visible, initial]);
  useLayoutEffect(
    () => () => {
      active.current = false;
      openSequence.current += 1;
    },
    [],
  );

  function change<K extends keyof TransitReviewValues>(
    key: K,
    value: TransitReviewValues[K],
  ) {
    if (key === 'sourceUrl') {
      openSequence.current += 1;
      setOpenError(null);
      setOpeningSource(false);
    }
    setForm((current) => {
      if (current.values[key] === value) return current;
      // 확인 뒤 값을 고치면 새 입력을 사용자가 다시 확인하게 한다.
      const values = {
        ...current.values,
        [key]: value,
        ...(key === 'checked' ? {} : { checked: false }),
      };
      return {
        ...current,
        values,
        errors: current.attempted ? validateTransitReview(values) : {},
      };
    });
  }

  function setDiscardOpen(discardOpen: boolean) {
    setForm((current) => ({ ...current, discardOpen }));
  }

  function requestClose() {
    if (JSON.stringify(form.values) === baseline.current) onClose();
    else setDiscardOpen(true);
  }

  function confirm() {
    const errors = validateTransitReview(form.values);
    setForm((current) => ({ ...current, attempted: true, errors }));
    if (Object.keys(errors).length) return;
    try {
      onConfirm(trimmedValues(form.values));
      onClose();
    } catch {
      setForm((current) => ({ ...current, errors: { _form: 'applyError' } }));
    }
  }

  function openSource() {
    const url = sourceUrl(form.values.sourceUrl);
    if (!url) {
      setForm((current) => ({
        ...current,
        errors: { ...current.errors, sourceUrl: 'urlError' },
      }));
      return;
    }
    const sequence = ++openSequence.current;
    setOpeningSource(true);
    setOpenError(null);
    // 외부 문서를 여는 행동은 검토 체크나 저장 성공으로 바꾸지 않는다.
    void Linking.openURL(url)
      .catch(() => {
        if (active.current && sequence === openSequence.current)
          setOpenError('openFailed');
      })
      .finally(() => {
        if (active.current && sequence === openSequence.current)
          setOpeningSource(false);
      });
  }

  function field(key: TextField, label: string, props: TextInputProps = {}) {
    const error = form.errors[key];
    return (
      <PlannerInput
        {...props}
        label={label}
        value={form.values[key]}
        error={error ? c[error] : undefined}
        onChangeText={(value) => change(key, value)}
      />
    );
  }

  return (
    <ActionSheet
      visible={visible}
      title={c.title}
      onClose={requestClose}
      dismissDisabled={form.discardOpen}
    >
      <PlannerCard>
        <PlannerText role="labelSmall">{c.from}</PlannerText>
        <PlannerText role="item">{fromTitle}</PlannerText>
        <PlannerText role="labelSmall">{c.to}</PlannerText>
        <PlannerText role="item">{toTitle}</PlannerText>
      </PlannerCard>
      <PlannerNotice>{c.notice}</PlannerNotice>
      <PlannerText role="labelSmall">{c.mode}</PlannerText>
      <View style={s.options}>
        <DesignButton
          label={c.transit}
          selected={form.values.mode === 'TRANSIT'}
          onPress={() => change('mode', 'TRANSIT')}
        />
        <DesignButton
          label={c.walk}
          selected={form.values.mode === 'WALK'}
          onPress={() => change('mode', 'WALK')}
        />
      </View>
      {form.errors.mode ? (
        <PlannerNotice warning>{c[form.errors.mode]}</PlannerNotice>
      ) : null}
      {field('sourceLabel', c.sourceLabel)}
      <PlannerText role="support" muted>
        {c.sourceHelp}
      </PlannerText>
      {field('sourceUrl', c.sourceUrl, {
        autoCapitalize: 'none',
        autoCorrect: false,
        inputMode: 'url',
      })}
      <PlannerButton
        label={c.openSource}
        icon="open-outline"
        onPress={openSource}
        disabled={!form.values.sourceUrl.trim()}
        loading={openingSource}
      />
      {openError ? <PlannerNotice warning>{c[openError]}</PlannerNotice> : null}
      {field('travelMinutes', c.travelMinutes, { inputMode: 'numeric' })}
      {field('walkingMinutes', c.walkingMinutes, { inputMode: 'numeric' })}
      {field('waitingMinutes', c.waitingMinutes, { inputMode: 'numeric' })}
      {field('transferMinutes', c.transferMinutes, { inputMode: 'numeric' })}
      <PlannerText role="support" muted>
        {c.minutesHelp}
      </PlannerText>
      {field('departureTime', c.departureTime, {
        autoCapitalize: 'none',
        autoCorrect: false,
      })}
      {field('arrivalTime', c.arrivalTime, {
        autoCapitalize: 'none',
        autoCorrect: false,
      })}
      <PlannerText role="labelSmall">{c.arrivalDayOffset}</PlannerText>
      <View style={s.options}>
        {(['', '0', '1', '2'] as const).map((offset, index) => (
          <DesignButton
            key={offset || 'unknown'}
            label={
              c[
                (
                  [
                    'offsetUnknown',
                    'offsetSameDay',
                    'offsetNextDay',
                    'offsetTwoDays',
                  ] as const
                )[index]!
              ]
            }
            selected={form.values.arrivalDayOffset === offset}
            onPress={() => change('arrivalDayOffset', offset)}
          />
        ))}
      </View>
      {form.errors.arrivalDayOffset ? (
        <PlannerNotice warning>{c[form.errors.arrivalDayOffset]}</PlannerNotice>
      ) : null}
      {field('memo', c.memo, { multiline: true })}
      <DesignButton
        label={c.checked}
        checked={form.values.checked}
        onPress={() => change('checked', !form.values.checked)}
      />
      <PlannerText role="support" muted>
        {c.checkedHelp}
      </PlannerText>
      <PlannerText role="support" muted>
        {c.draftHelp}
      </PlannerText>
      {form.errors._form ? (
        <PlannerNotice warning>{c[form.errors._form]}</PlannerNotice>
      ) : null}
      <PlannerButton label={c.confirm} primary onPress={confirm} />
      <PlannerButton label={c.cancel} quiet onPress={requestClose} />
      <ConfirmDialog
        visible={visible && form.discardOpen}
        title={c.leaveTitle}
        description={c.leaveDescription}
        priority={100}
        onClose={() => setDiscardOpen(false)}
        actions={[
          {
            label: c.keepEditing,
            variant: 'primary',
            onPress: () => setDiscardOpen(false),
          },
          {
            label: c.discard,
            variant: 'danger',
            onPress: () => {
              setDiscardOpen(false);
              onClose();
            },
          },
        ]}
      />
    </ActionSheet>
  );
}

export default TransitReviewSheet;

const s = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: numberToken('layout.controlGap'),
  },
});
