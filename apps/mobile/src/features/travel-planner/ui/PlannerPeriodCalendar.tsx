import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/ui/AppText';

export type PlannerPeriodCalendarLocale = 'ko' | 'en' | 'ja';

export type PlannerPeriodCalendarPalette = {
  surface: string;
  text: string;
  muted: string;
  outline: string;
  primary: string;
  onPrimary: string;
  selected: string;
  warning: string;
};

export type PlannerPeriodCalendarProps = {
  initialStart: string;
  initialEnd: string;
  maximumDate?: string;
  locale: PlannerPeriodCalendarLocale;
  onApply: (start: string, end: string, dayCount: number) => void;
  palette: PlannerPeriodCalendarPalette;
};

type DateParts = {
  year: number;
  month: number;
  day: number;
};

type YearMonth = {
  year: number;
  month: number;
};

type CalendarCell = {
  iso: string;
  day: number;
  year: number;
  month: number;
  isOutsideMonth: boolean;
};

type SelectionDraft = {
  start: string | null;
  end: string | null;
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
const MAX_RANGE_DAYS = 30;
const GRID_CELL_COUNT = 42;

const EN_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const LOCALE_COPY = {
  ko: {
    weekdays: ['일', '월', '화', '수', '목', '금', '토'],
    prevMonth: '이전 달',
    nextMonth: '다음 달',
    pickStart: '시작일을 선택해 주세요.',
    pickEnd: (start: string) => `${start} 시작 · 종료일을 선택해 주세요.`,
    selectedRange: (start: string, end: string, days: number) =>
      `${start} ~ ${end} (${days}일)`,
    maxDaysError: '여행 기간은 최대 30일까지 선택할 수 있어요.',
    today: '오늘',
    start: '시작일',
    end: '종료일',
    between: '선택 기간',
    outsideMonth: '다른 달',
    disabled: '선택 불가',
  },
  en: {
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    pickStart: 'Select a start date.',
    pickEnd: (start: string) => `${start} start · Select an end date.`,
    selectedRange: (start: string, end: string, days: number) =>
      `${start} – ${end} (${days} ${days === 1 ? 'day' : 'days'})`,
    maxDaysError: 'Trips can be up to 30 days.',
    today: 'Today',
    start: 'Start date',
    end: 'End date',
    between: 'In selected range',
    outsideMonth: 'Outside current month',
    disabled: 'Unavailable',
  },
  ja: {
    weekdays: ['日', '月', '火', '水', '木', '金', '土'],
    prevMonth: '前の月',
    nextMonth: '次の月',
    pickStart: '開始日を選択してください。',
    pickEnd: (start: string) => `${start} 開始 · 終了日を選択してください。`,
    selectedRange: (start: string, end: string, days: number) =>
      `${start} 〜 ${end}（${days}日間）`,
    maxDaysError: '旅行期間は最大30日まで選択できます。',
    today: '今日',
    start: '開始日',
    end: '終了日',
    between: '選択期間内',
    outsideMonth: '前後の月',
    disabled: '選択不可',
  },
} as const;

function padTwo(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${padTwo(month)}-${padTwo(day)}`;
}

function parseIsoDate(iso: string | undefined): DateParts | null {
  if (!iso) {
    return null;
  }
  const match = ISO_DATE_PATTERN.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // UTC 정오 기준으로 검증해 서머타임·시간대 오프셋으로 인한 날짜 밀림을 방지합니다.
  const check = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toUtcMiddayMs(iso: string): number {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return Number.NaN;
  }
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0);
}

function countInclusiveDays(startIso: string, endIso: string): number {
  const diffMs = toUtcMiddayMs(endIso) - toUtcMiddayMs(startIso);
  return Math.round(diffMs / MS_PER_DAY) + 1;
}

function getLocalTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function shiftYearMonth(current: YearMonth, deltaMonths: number): YearMonth {
  const totalMonths = current.year * 12 + (current.month - 1) + deltaMonths;
  const year = Math.floor(totalMonths / 12);
  const month = (((totalMonths % 12) + 12) % 12) + 1;
  return { year, month };
}

function compareYearMonth(a: YearMonth, b: YearMonth): number {
  if (a.year !== b.year) {
    return a.year - b.year;
  }
  return a.month - b.month;
}

function formatMonthTitle(
  year: number,
  month: number,
  locale: PlannerPeriodCalendarLocale,
): string {
  if (locale === 'ko') {
    return `${year}년 ${month}월`;
  }
  if (locale === 'ja') {
    return `${year}年${month}月`;
  }
  return `${EN_MONTH_NAMES[month - 1]} ${year}`;
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDayOfMonth = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
  const leadingDays = firstDayOfMonth.getUTCDay();
  const gridStartMs = firstDayOfMonth.getTime() - leadingDays * MS_PER_DAY;
  const cells: CalendarCell[] = [];

  for (let index = 0; index < GRID_CELL_COUNT; index += 1) {
    const cellDate = new Date(gridStartMs + index * MS_PER_DAY);
    const cellYear = cellDate.getUTCFullYear();
    const cellMonth = cellDate.getUTCMonth() + 1;
    const cellDay = cellDate.getUTCDate();
    cells.push({
      iso: toIsoDate(cellYear, cellMonth, cellDay),
      day: cellDay,
      year: cellYear,
      month: cellMonth,
      isOutsideMonth: cellYear !== year || cellMonth !== month,
    });
  }

  return cells;
}

function resolveInitialDraft(
  initialStart: string,
  initialEnd: string,
  normalizedMaxDate: string | null,
): SelectionDraft {
  const startParts = parseIsoDate(initialStart);
  if (!startParts) {
    return { start: null, end: null };
  }
  const startIso = toIsoDate(startParts.year, startParts.month, startParts.day);
  if (normalizedMaxDate && startIso > normalizedMaxDate) {
    return { start: null, end: null };
  }

  const endParts = parseIsoDate(initialEnd);
  if (!endParts) {
    return { start: startIso, end: null };
  }
  const endIso = toIsoDate(endParts.year, endParts.month, endParts.day);
  if (endIso < startIso) {
    return { start: startIso, end: null };
  }
  if (normalizedMaxDate && endIso > normalizedMaxDate) {
    return { start: startIso, end: null };
  }
  return { start: startIso, end: endIso };
}

function resolveInitialMonth(
  draftStart: string | null,
  normalizedMaxDate: string | null,
  todayIso: string,
): YearMonth {
  const anchorIso =
    draftStart ??
    (normalizedMaxDate && normalizedMaxDate < todayIso
      ? normalizedMaxDate
      : todayIso);
  const parsed = parseIsoDate(anchorIso);
  if (parsed) {
    return { year: parsed.year, month: parsed.month };
  }
  const fallback = parseIsoDate(todayIso)!;
  return { year: fallback.year, month: fallback.month };
}

export function PlannerPeriodCalendar({
  initialStart,
  initialEnd,
  maximumDate,
  locale,
  onApply,
  palette,
}: PlannerPeriodCalendarProps) {
  const copy = LOCALE_COPY[locale];
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const normalizedMaxDate = useMemo(() => {
    const parsed = parseIsoDate(maximumDate);
    return parsed ? toIsoDate(parsed.year, parsed.month, parsed.day) : null;
  }, [maximumDate]);

  const maxYearMonth = useMemo<YearMonth | null>(() => {
    const parsed = parseIsoDate(normalizedMaxDate ?? undefined);
    return parsed ? { year: parsed.year, month: parsed.month } : null;
  }, [normalizedMaxDate]);

  const initialDraft = useMemo(
    () => resolveInitialDraft(initialStart, initialEnd, normalizedMaxDate),
    [initialStart, initialEnd, normalizedMaxDate],
  );

  const [draft, setDraft] = useState<SelectionDraft>(initialDraft);
  const [viewMonth, setViewMonth] = useState<YearMonth>(() =>
    resolveInitialMonth(initialDraft.start, normalizedMaxDate, todayIso),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 같은 제스처에서 중복 탭이 들어와도 onApply가 한 번만 호출되도록 동기 참조를 유지합니다.
  const draftRef = useRef<SelectionDraft>(initialDraft);

  const cells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const weeks = useMemo(() => {
    const rows: CalendarCell[][] = [];
    for (let offset = 0; offset < cells.length; offset += 7) {
      rows.push(cells.slice(offset, offset + 7));
    }
    return rows;
  }, [cells]);

  const isNextMonthDisabled =
    maxYearMonth !== null && compareYearMonth(viewMonth, maxYearMonth) >= 0;

  const statusText = useMemo(() => {
    if (!draft.start) {
      return copy.pickStart;
    }
    if (!draft.end) {
      return copy.pickEnd(draft.start);
    }
    const days = countInclusiveDays(draft.start, draft.end);
    return copy.selectedRange(draft.start, draft.end, days);
  }, [copy, draft.end, draft.start]);

  const handlePrevMonth = () => {
    setViewMonth((prev) => shiftYearMonth(prev, -1));
  };

  const handleNextMonth = () => {
    if (isNextMonthDisabled) {
      return;
    }
    setViewMonth((prev) => shiftYearMonth(prev, 1));
  };

  const handleDayPress = (cell: CalendarCell) => {
    if (normalizedMaxDate && cell.iso > normalizedMaxDate) {
      return;
    }

    const current = draftRef.current;

    if (!current.start || current.end !== null) {
      const nextDraft: SelectionDraft = { start: cell.iso, end: null };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      setErrorMessage(null);
      if (cell.isOutsideMonth) {
        setViewMonth({ year: cell.year, month: cell.month });
      }
      return;
    }

    if (cell.iso < current.start) {
      const nextDraft: SelectionDraft = { start: cell.iso, end: null };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      setErrorMessage(null);
      if (cell.isOutsideMonth) {
        setViewMonth({ year: cell.year, month: cell.month });
      }
      return;
    }

    const dayCount = countInclusiveDays(current.start, cell.iso);
    if (dayCount > MAX_RANGE_DAYS) {
      setErrorMessage(copy.maxDaysError);
      return;
    }

    const completedDraft: SelectionDraft = {
      start: current.start,
      end: cell.iso,
    };
    draftRef.current = completedDraft;
    setDraft(completedDraft);
    setErrorMessage(null);
    onApply(current.start, cell.iso, dayCount);
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.surface, borderColor: palette.outline },
      ]}
    >
      <View style={styles.headerRow}>
        <Pressable
          testID="period-calendar-prev-month"
          accessibilityRole="button"
          accessibilityLabel={copy.prevMonth}
          onPress={handlePrevMonth}
          style={({ pressed }) => [
            styles.navButton,
            { borderColor: palette.outline, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.navArrow, { color: palette.text }]}>‹</Text>
        </Pressable>

        <Text
          testID="period-month"
          accessibilityLabel={toIsoDate(
            viewMonth.year,
            viewMonth.month,
            1,
          ).slice(0, 7)}
          accessibilityRole="header"
          style={[styles.monthTitle, { color: palette.text }]}
        >
          {formatMonthTitle(viewMonth.year, viewMonth.month, locale)}
        </Text>

        <Pressable
          testID="period-calendar-next-month"
          accessibilityRole="button"
          accessibilityLabel={copy.nextMonth}
          accessibilityState={{ disabled: isNextMonthDisabled }}
          disabled={isNextMonthDisabled}
          onPress={handleNextMonth}
          style={({ pressed }) => [
            styles.navButton,
            {
              borderColor: palette.outline,
              opacity: isNextMonthDisabled ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.navArrow,
              { color: isNextMonthDisabled ? palette.muted : palette.text },
            ]}
          >
            ›
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.statusText, { color: palette.muted }]}>
        {statusText}
      </Text>

      {errorMessage ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorText, { color: palette.warning }]}
        >
          {errorMessage}
        </Text>
      ) : null}

      <View style={styles.weekdayRow}>
        {copy.weekdays.map((weekday) => (
          <View key={weekday} style={styles.weekdayCell}>
            <Text style={[styles.weekdayLabel, { color: palette.muted }]}>
              {weekday}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {weeks.map((week) => (
          <View key={week[0]?.iso} style={styles.weekRow}>
            {week.map((cell) => {
              const isDisabled =
                normalizedMaxDate !== null && cell.iso > normalizedMaxDate;
              const isToday = cell.iso === todayIso;
              const isStart = draft.start === cell.iso;
              const isEnd = draft.end === cell.iso;
              const isSingleDay = isStart && isEnd;
              const isBetween =
                draft.start !== null &&
                draft.end !== null &&
                cell.iso > draft.start &&
                cell.iso < draft.end;
              const isEndpoint = isStart || isEnd;
              const isSelected = isEndpoint || isBetween;
              const hasRangeSpan =
                draft.start !== null &&
                draft.end !== null &&
                draft.start !== draft.end;

              const stateNotes: string[] = [];
              if (isToday) stateNotes.push(copy.today);
              if (isStart) stateNotes.push(copy.start);
              if (isEnd && !isSingleDay) stateNotes.push(copy.end);
              if (isBetween) stateNotes.push(copy.between);
              if (cell.isOutsideMonth) stateNotes.push(copy.outsideMonth);
              if (isDisabled) stateNotes.push(copy.disabled);
              const accessibilityLabel =
                stateNotes.length > 0
                  ? `${cell.iso}, ${stateNotes.join(', ')}`
                  : cell.iso;

              const dayTextColor = isEndpoint
                ? palette.onPrimary
                : isDisabled || cell.isOutsideMonth
                  ? palette.muted
                  : palette.text;

              return (
                <Pressable
                  key={cell.iso}
                  testID={`period-day-${cell.iso}`}
                  accessibilityRole="button"
                  accessibilityLabel={accessibilityLabel}
                  accessibilityState={{
                    disabled: isDisabled,
                    selected: isSelected,
                  }}
                  disabled={isDisabled}
                  onPress={() => handleDayPress(cell)}
                  style={styles.dayCell}
                >
                  {isBetween ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.rangeFillFull,
                        { backgroundColor: palette.selected },
                      ]}
                    />
                  ) : null}
                  {hasRangeSpan && isStart ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.rangeFillRight,
                        { backgroundColor: palette.selected },
                      ]}
                    />
                  ) : null}
                  {hasRangeSpan && isEnd ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.rangeFillLeft,
                        { backgroundColor: palette.selected },
                      ]}
                    />
                  ) : null}

                  <View
                    style={[
                      styles.dayCircle,
                      isEndpoint ? { backgroundColor: palette.primary } : null,
                      isToday && !isEndpoint
                        ? {
                            borderWidth: 1.5,
                            borderColor: palette.primary,
                          }
                        : null,
                      isDisabled
                        ? styles.disabledOpacity
                        : cell.isOutsideMonth && !isSelected
                          ? styles.outsideOpacity
                          : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        { color: dayTextColor },
                        isEndpoint || isToday ? styles.dayTextEmphasized : null,
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {isToday ? (
                      <View
                        style={[
                          styles.todayDot,
                          {
                            backgroundColor: isEndpoint
                              ? palette.onPrimary
                              : palette.primary,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  navButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrow: {
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '600',
  },
  monthTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
    paddingHorizontal: 8,
  },
  statusText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  weekdayRow: {
    flexDirection: 'row',
    width: '100%',
    marginBottom: 4,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  weekdayLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  grid: {
    width: '100%',
  },
  weekRow: {
    flexDirection: 'row',
    width: '100%',
  },
  dayCell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rangeFillFull: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 36,
  },
  rangeFillRight: {
    position: 'absolute',
    left: '50%',
    right: 0,
    height: 36,
  },
  rangeFillLeft: {
    position: 'absolute',
    left: 0,
    right: '50%',
    height: 36,
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  },
  dayTextEmphasized: {
    fontWeight: '700',
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },
  outsideOpacity: {
    opacity: 0.45,
  },
  disabledOpacity: {
    opacity: 0.35,
  },
});
