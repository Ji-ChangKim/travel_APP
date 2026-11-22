import { t } from '@/features/localization/translate';
import Text from '@/components/ui/AppText';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import { SUPPORTED_CURRENCIES, type WorkspaceSnapshot } from '@wherego/domain';
import { type RefObject } from 'react';
import type { LedgerAction } from './LedgerUI';
import {
  ScheduleOptions,
  ExpenseOptions,
  MetadataOptions,
} from './PlanEditorOptions';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScheduleFlightFields from '../../planning/ui/FlightEntryFields';
import GooglePlace from '../../schedule/ui/GooglePlace';
import PlaceSearch from '../../schedule/ui/PlaceSearch';
import ReceiptConfirmation from '../../receipt/ui/ReceiptConfirmation';
import ReceiptDuplicates from '../../receipt/ui/ReceiptDuplicates';
import ReceiptMenuEditor from '../../receipt/ui/ReceiptMenuEditor';
import ReceiptReview from '../../receipt/manager/ReceiptReview';
import ScheduleLocation from '../../schedule/manager/ScheduleLocation';
import ReceiptOriginal from '../../receipt/ui/ReceiptOriginal';
import { DateField } from '../../planning/ui/TravelInputs';
import TripCalendar from '../../planning/ui/TripCalendar';
import TripPeriodSummary from '../../planning/ui/TripPeriodSummary';
import type { PlanForm } from '../../shared/model/forms';
import { ledgerStyles as l, ledgerColors } from '../styles/ledgerTheme';
import { publicationIssue } from '../../community/model/publication';
import { receiptCanSave } from '../../receipt/model/receiptFlow';
import { type TripPeriodImpact } from '../../planning/model/tripPeriod';
import { Action, Field } from '../../shared/ui/ui';
import { styles } from '../../hub/styles/workspaceStyles';

export const labels: Record<string, string> = {
  title: '제목',
  country: '국가',
  city: '도시·지역',
  startDate: '시작일',
  endDate: '종료일',
  timezone: '현지 시간대',
  defaultCurrency: '기본 통화',
  timeSlot: '일정 시간 (HH:mm)',
  sortOrder: '일정 순서',
  address: '지역명·주소',
  memo: '일정 메모',
  amount: '금액',
  merchant: '영수증 상호',
  transactionDate: '실제 결제 날짜',
  details: '구매 내역',
  body: '공유 소개 · 선택',
  planTitle: '이날 제목 · 선택',
  planConcept: '이날 소개 · 선택',
};
// renderPlanEditor이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderPlanEditorProps = {
  form: PlanForm | null;
  onClose: () => void;
  busy: boolean;
  locked: boolean;
  receiptScroll: RefObject<ScrollView | null>;
  wide: boolean;
  snapshot: WorkspaceSnapshot | undefined;
  userId: string;
  onChange: (key: string, value: string) => void;
  onRescan: () => void;
  onReceipt: (camera: boolean) => void;
  chooseReceiptValue: (
    key: string,
    value: string,
  ) => Promise<number | undefined>;
  periodImpact: TripPeriodImpact | null;
  error: string;
  conflicted: boolean;
  SaveAction: typeof Action | typeof LedgerAction;
  onSave: () => void;
  onReload: () => void;
};

// 폼 종류별 입력과 저장·닫기 행동을 배치한다.
export function renderPlanEditor({
  form,
  onClose,
  busy,
  locked,
  receiptScroll,
  wide,
  snapshot,
  userId,
  onChange,
  onRescan,
  onReceipt,
  chooseReceiptValue,
  periodImpact,
  error,
  conflicted,
  SaveAction,
  onSave,
  onReload,
}: RenderPlanEditorProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    <>
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={[
          styles.modal,
          form?.kind === 'receipt' && { backgroundColor: ledgerColors.canvas },
        ]}
      >
        <ScreenHeader
          title={
            form?.kind === 'publish'
              ? t('커뮤니티 공개')
              : form?.kind === 'receipt'
                ? form.values.receiptOperation === 'update'
                  ? t('영수증 수정')
                  : t('영수증 확인')
                : form?.kind === 'expense'
                  ? t('장소 · 금액 입력')
                  : form?.kind === 'metadata'
                    ? t('여행 정보 수정')
                    : form?.kind === 'period'
                      ? t('여행 기간 변경')
                      : form?.kind === 'dayPlan'
                        ? t('이날 소개')
                        : t('여행 내용 작성')
          }
          backLabel={t('닫기')}
          onBack={onClose}
          disabled={busy || locked}
        />
        <ScrollView
          ref={receiptScroll}
          contentContainerStyle={
            form?.kind === 'receipt'
              ? [l.content, wide && l.wideContent]
              : styles.content
          }
          keyboardShouldPersistTaps="handled"
        >
          {form && (
            <>
              {renderReceiptOriginal({
                form,
                snapshot,
                wide,
                userId,
                busy,
                onChange,
                onRescan,
                onReceipt,
              })}
              {renderScheduleContext({
                form,
                userId,
                snapshot,
                busy,
                onChange,
                onReceipt,
              })}
              {form.kind === 'period' && (
                <TripCalendar
                  values={{
                    ...form.values,
                    timezone: snapshot?.trip.timezone || 'Asia/Seoul',
                    country: snapshot?.trip.country || '',
                    city: snapshot?.trip.city || '',
                  }}
                  onChange={onChange}
                />
              )}
              {form.kind === 'expense' && (
                <Text style={styles.subtitle}>
                  {t('제목과 금액은 필수 입력이며, 메모는 선택 입력이에요.')}
                </Text>
              )}
              {renderPlanFields({ form, onChange })}
              <ScheduleOptions
                form={form}
                onChange={onChange}
                busy={busy}
                snapshot={snapshot}
              />
              {renderExpenseCurrency({ form, busy, onChange })}
              {renderExpenseLink({ form, busy, onChange, snapshot })}
              {form.kind === 'receipt' &&
                ['ready', 'manual'].includes(
                  form.values.receiptStatus || '',
                ) && (
                  <ReceiptMenuEditor
                    form={form}
                    busy={busy || locked}
                    onChange={onChange}
                  />
                )}
              {form.kind === 'receipt' && snapshot && (
                <ReceiptDuplicates
                  form={form}
                  snapshot={snapshot}
                  busy={busy || locked}
                  onChange={onChange}
                />
              )}
              <ExpenseOptions form={form} onChange={onChange} />
              <MetadataOptions form={form} onChange={onChange} />
              {form.kind === 'receipt' &&
                ['ready', 'manual'].includes(
                  form.values.receiptStatus || '',
                ) && (
                  <ReceiptConfirmation
                    form={form}
                    busy={busy}
                    onChange={chooseReceiptValue}
                  />
                )}
              {form.kind === 'period' && (
                <TripPeriodSummary impact={periodImpact} />
              )}
            </>
          )}
          {error && (
            <Text style={styles.error} accessibilityRole="alert">
              {t(error)}
            </Text>
          )}
          {renderPlanSaveActions({
            SaveAction,
            busy,
            form,
            locked,
            periodImpact,
            snapshot,
            onSave,
            conflicted,
            onReload,
          })}
        </ScrollView>
      </SafeAreaView>
    </>
  );
}
// renderExpenseLink이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderExpenseLinkProps = {
  form: PlanForm;
  busy: boolean;
  onChange: (key: string, value: string) => void;
  snapshot: WorkspaceSnapshot | undefined;
};

// 폼의 저장 가능 상태와 저장·충돌 복구 행동을 표시한다.
function renderPlanSaveActions({
  SaveAction,
  busy,
  form,
  locked,
  periodImpact,
  snapshot,
  onSave,
  conflicted,
  onReload,
}: {
  SaveAction: typeof Action | typeof LedgerAction;
  busy: boolean;
  form: PlanForm | null;
  locked: boolean;
  periodImpact: TripPeriodImpact | null;
  snapshot: WorkspaceSnapshot | undefined;
  onSave: () => void;
  conflicted: boolean;
  onReload: () => void;
}) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    <View style={styles.row}>
      <SaveAction
        allowWhileLocked
        variant="primary"
        label={
          busy
            ? t('저장 중…')
            : form?.kind === 'publish'
              ? t('확인하고 게시')
              : form?.kind === 'receipt'
                ? form.values.receiptOperation === 'update'
                  ? t('변경 저장')
                  : t('영수증 저장')
                : t('확인하고 저장')
        }
        disabled={
          (form?.kind === 'period' &&
            !locked &&
            Boolean(periodImpact?.blocked)) ||
          (form?.kind === 'receipt' &&
            !locked &&
            !receiptCanSave(form, snapshot)) ||
          (form?.kind === 'publish' &&
            !locked &&
            Boolean(snapshot && publicationIssue(snapshot, form.values)))
        }
        loading={busy}
        onPress={onSave}
      />
      {conflicted && (
        <Action
          allowWhileLocked
          label={t('최신 내용 불러오기')}
          disabled={busy}
          onPress={onReload}
        />
      )}
    </View>
  );
}

// 비용에 연결할 일정 선택을 표시한다.
export function renderExpenseLink({
  form,
  busy,
  onChange,
  snapshot,
}: RenderExpenseLinkProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    (form.kind === 'expense' ||
      (form.kind === 'receipt' &&
        ['ready', 'manual'].includes(form.values.receiptStatus || ''))) && (
      <View style={styles.card}>
        <Text style={styles.title}>{t('연결할 일정')}</Text>
        {form.kind === 'receipt' && (
          <Text style={l.meta}>
            {!form.values.dayId
              ? t(
                  '여행 기간 안의 결제 날짜를 입력해 주세요. 다른 여행의 영수증이라면 돌아가서 여행을 선택해 주세요.',
                )
              : !form.values.scheduleId &&
                  form.values.newReceiptPlace !== 'true'
                ? t('기존 일정이나 새 장소 기록을 선택해 주세요.')
                : t('기존 계획은 바꾸지 않고 결제 기록만 연결해요.')}
          </Text>
        )}
        {
          <Action
            label={
              form.kind === 'receipt'
                ? t('새 장소 기록 만들기')
                : t('새 기록 / 일정 연결 없이')
            }
            selected={
              form.kind === 'expense'
                ? !form.values.scheduleId
                : form.values.newReceiptPlace === 'true'
            }
            disabled={busy}
            onPress={() => {
              // 영수증은 새 일정을 생성하고 수동 비용은 여행 전체에 연결한다.
              onChange(
                form.kind === 'receipt' ? 'newReceiptPlace' : 'scheduleId',
                form.kind === 'receipt' ? 'true' : '',
              );
            }}
          />
        }
        {form.values.receiptOperation === 'update' && (
          <Text style={styles.subtitle}>
            {t(
              '결제일에 맞는 기존 일정이나 새 장소를 선택해 주세요. 이전 일정은 그대로 남아요.',
            )}
          </Text>
        )}
        {snapshot?.itinerary
          .filter((item) => {
            // 영수증은 실제 결제 날짜에 속한 일정만 연결한다.
            return form.kind !== 'receipt' || item.dayId === form.values.dayId;
          })
          .map((item) => (
            <Action
              key={item.id}
              label={item.title}
              selected={form.values.scheduleId === item.id}
              disabled={busy}
              onPress={() => {
                // 일정의 실제 DAY도 함께 연결한다.
                onChange('scheduleId', item.id);
              }}
            />
          ))}
      </View>
    )
  );
}
// renderExpenseCurrency이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderExpenseCurrencyProps = {
  form: PlanForm;
  busy: boolean;
  onChange: (key: string, value: string) => void;
};

// 비용과 지원 통화 선택을 표시한다.
export function renderExpenseCurrency({
  form,
  busy,
  onChange,
}: RenderExpenseCurrencyProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    (form.kind === 'expense' ||
      (form.kind === 'receipt' &&
        ['ready', 'manual'].includes(form.values.receiptStatus || '') &&
        (form.values.receiptEditing === 'true' ||
          form.values.receiptStatus === 'manual'))) && (
      <View style={styles.row}>
        {SUPPORTED_CURRENCIES.map((currency) => (
          <Action
            key={currency}
            label={currency}
            selected={
              (form.values.currency || form.values.defaultCurrency) === currency
            }
            size="chip"
            disabled={busy}
            onPress={() => {
              // 금액은 선택 통화의 정밀도로 검사한다.
              onChange(
                form.kind === 'trip' ? 'defaultCurrency' : 'currency',
                currency,
              );
            }}
          />
        ))}
      </View>
    )
  );
}
// renderPlanFields이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderPlanFieldsProps = {
  form: PlanForm;
  onChange: (key: string, value: string) => void;
};

// 폼 종류에 맞는 입력 필드와 라벨을 표시한다.
export function renderPlanFields({ form, onChange }: RenderPlanFieldsProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return Object.entries(form.values)
    .filter(([key]) => {
      // 식별자와 선택 필드는 자유 입력으로 노출하지 않는다.
      return (
        form.kind !== 'receipt' &&
        Boolean(labels[key]) &&
        !(
          form.kind === 'publish' &&
          form.values.kind === 'plan' &&
          key === 'title'
        ) &&
        !(
          form.kind === 'trip' &&
          [
            'country',
            'city',
            'title',
            'startDate',
            'endDate',
            'timezone',
            'defaultCurrency',
          ].includes(key)
        ) &&
        !(form.kind === 'metadata' && ['country', 'city'].includes(key)) &&
        key !== 'sortOrder'
      );
    })
    .map(([key, value]) =>
      ['startDate', 'endDate', 'transactionDate', 'timeSlot'].includes(key) ? (
        <DateField
          key={key}
          label={labels[key]!}
          value={value}
          mode={key === 'timeSlot' ? 'time' : 'date'}
          minimumDate={key === 'endDate' ? form.values.startDate : undefined}
          maximumDate={key === 'startDate' ? form.values.endDate : undefined}
          onChange={(next) => {
            // 달력에서 선택한 날짜만 폼에 반영한다.
            onChange(key, next);
          }}
        />
      ) : (
        <Field
          key={key}
          label={
            key === 'body' && form.values.kind === 'plan'
              ? '계획 소개'
              : labels[key]!
          }
          value={value}
          inputMode={key === 'amount' ? 'numeric' : 'text'}
          placeholder={
            key === 'amount'
              ? t('0보다 큰 숫자만 입력해 주세요.')
              : ['memo', 'address'].includes(key)
                ? t('선택 입력')
                : undefined
          }
          multiline={['memo', 'body', 'details', 'planConcept'].includes(key)}
          onChange={(next) => {
            // 해당 필드 하나만 변경한다.
            onChange(key, next);
          }}
        />
      ),
    );
}
// renderScheduleContext이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderScheduleContextProps = {
  form: PlanForm;
  userId: string;
  snapshot: WorkspaceSnapshot | undefined;
  busy: boolean;
  onChange: (key: string, value: string) => void;
  onReceipt: (camera: boolean) => void;
};

// 일정의 항공·날짜·장소 선택을 표시한다.
export function renderScheduleContext({
  form,
  userId,
  snapshot,
  busy,
  onChange,
}: RenderScheduleContextProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    form.kind === 'schedule' && (
      <>
        <ScheduleFlightFields
          userId={userId}
          date={
            snapshot?.days.find((day) => {
              // 선택 DAY의 출발 날짜만 조회에 사용한다.
              return day.id === form.values.dayId;
            })?.tripDate || ''
          }
          disabled={busy}
          values={form.values}
          onChange={onChange}
        />
        <PlaceSearch
          key={`${form.id}:${form.values.dayId}:${form.values.type}`}
          userId={userId}
          city={snapshot?.trip.city || ''}
          disabled={busy}
          initialShare={form.values.sharedMapsText}
          onImport={(place) => {
            // 공유 링크의 이름·주소·위치를 저장 전 폼에 채운다.
            if (place.query) onChange('title', place.query);
            onChange('address', place.address || '');
            onChange('googlePlaceId', place.googlePlaceId);
            onChange(
              'mapLocation',
              place.latitude === undefined || place.longitude === undefined
                ? ''
                : JSON.stringify({
                    latitude: place.latitude,
                    longitude: place.longitude,
                  }),
            );
          }}
          onSelect={(placeId, authoredTitle) => {
            // 사용자 제목과 구글 장소 ID만 영구 기록에 포함한다.
            onChange('googlePlaceId', placeId);
            onChange('title', authoredTitle);
            // 다른 공유 장소를 고르면 이전 위치 핀을 재사용하지 않는다.
            onChange('mapLocation', '');
          }}
        />
        {form.values.googlePlaceId && (
          <>
            <GooglePlace
              userId={userId}
              placeId={form.values.googlePlaceId}
              label={form.values.title || ''}
            />
            <Action
              label={t('선택한 구글 장소 연결 해제')}
              disabled={busy}
              onPress={() => {
                // 사용자 작성 내용은 유지하고 장소 참조만 해제한다.
                onChange('googlePlaceId', '');
              }}
            />
          </>
        )}
        <ScheduleLocation
          form={form}
          snapshot={snapshot}
          disabled={busy}
          onChange={onChange}
        />
      </>
    )
  );
}
// renderReceiptOriginal이 읽는 값과 실행 가능한 행동의 계약이다.
type RenderReceiptOriginalProps = {
  form: PlanForm;
  snapshot: WorkspaceSnapshot | undefined;
  wide: boolean;
  userId: string;
  busy: boolean;
  onChange: (key: string, value: string) => void;
  onRescan: () => void;
  onReceipt: (camera: boolean) => void;
};

// 영수증 원본과 확인 항목을 나란히 배치한다.
export function renderReceiptOriginal({
  form,
  snapshot,
  wide,
  userId,
  busy,
  onChange,
  onRescan,
  onReceipt,
}: RenderReceiptOriginalProps) {
  // 전달받은 값과 행동을 기존 화면 규격으로 표시한다.

  return (
    form.kind === 'receipt' &&
    snapshot && (
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 24 }}>
        <View style={wide ? { width: 360, gap: 12 } : { gap: 12 }}>
          <Text style={l.eyebrow}>{t('영수증 원본')}</Text>
          <ReceiptOriginal
            userId={userId}
            tripId={snapshot.trip.id}
            mediaId={form.values.mediaId!}
            retained={
              form.values.receiptOperation !== 'update' ||
              form.values.keepPhoto !== 'false'
            }
            disabled={busy}
          />
          <Text style={l.meta}>
            {t(
              '사진과 읽은 내용을 비교해 주세요. 등록 전에는 지출이 추가되지 않아요.',
            )}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 16 }}>
          <ReceiptReview
            form={form}
            snapshot={snapshot}
            busy={busy}
            onChange={onChange}
            onRetry={onRescan}
            onPhoto={() => {
              // 촬영이 잘못되었을 때 다른 원본을 선택한다.
              return onReceipt(false);
            }}
          />
        </View>
      </View>
    )
  );
}
