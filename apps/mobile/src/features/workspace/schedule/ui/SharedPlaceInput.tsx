import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import Text from '@/components/ui/AppText';
import {
  useState,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
  type RefObject,
} from 'react';
import { View } from 'react-native';
import { useTripStore } from '@/stores/useTripStore';
import { importMapsLink, type MapsPlace } from '../manager/mapsLinkImport';
import { Action, Field } from '../../shared/ui/ui';
import { styles } from '../../hub/styles/workspaceStyles';

import { ScheduleButton, ScheduleField } from './ScheduleControls';
import { scheduleStyles as schedule } from '../styles/scheduleTheme';

type State = {
  text: string;
  busy: boolean;
  error: string;
  preview: MapsPlace | null;
  added: boolean;
};
type Set = Dispatch<SetStateAction<State>>;
type Props = {
  userId: string;
  disabled: boolean;
  initialText?: string;
  compact?: boolean;
  onImport: (place: MapsPlace) => void;
};

// 변경한 공유문과 요청 상태를 동일한 입력 상태로 보관한다.
function patch(set: Set, values: Partial<State>): void {
  // 완료가 늦은 응답은 호출자에서 요청 번호로 구분한다.
  return set((state) => {
    // 지정한 필드만 갱신하고 다른 입력은 유지한다.
    return { ...state, ...values };
  });
}

// 새 검색 입력은 이전 공유 링크 요청을 무효화한다.
function nextRequest(request: RefObject<number>): number {
  // 같은 링크를 연속 확인하더라도 최신 요청만 적용한다.
  return ++request.current;
}

// 요청 번호가 여전히 최신인 경우만 결과를 반영한다.
function applyCurrent(
  request: RefObject<number>,
  id: number,
  set: Set,
  values: Partial<State>,
): void {
  // 사용자가 고친 링크에 이전 결과가 덮어쓰이지 않게 한다.
  return request.current === id ? patch(set, values) : undefined;
}

// 공유 링크 하나를 인증된 서버에서 확인한다.
function importLink(
  props: Props,
  state: State,
  set: Set,
  request: RefObject<number>,
  id: number,
): void {
  // 링크 후보를 일정으로 저장하기 전에 사용자가 확인한다.
  return void Promise.resolve(
    patch(set, { busy: true, error: '', preview: null, added: false }),
  )
    .then(() => {
      // 저장 전 확인할 장소 후보 하나만 만든다.
      return importMapsLink(state.text, props.userId);
    })
    .then((preview) => {
      return applyCurrent(request, id, set, { preview });
    })
    .catch(() => {
      // 저장 목록·지원하지 않는 링크는 장소별 공유 또는 직접 검색을 안내한다.
      return applyCurrent(request, id, set, {
        error:
          '장소 링크를 확인하지 못했어요. Google 지도에서 장소 하나를 공유한 링크인지 확인해 주세요.',
      });
    })
    .finally(() => {
      // 새 요청의 로딩 상태를 이전 요청이 변경하지 않는다.
      return applyCurrent(request, id, set, { busy: false });
    });
}

// 주소 확인 결과는 명시적 선택 후 장소 검색 또는 일정 편집에 반영한다.
function SharedPlaceView({
  props,
  state,
  set,
  request,
}: {
  props: Props;
  state: State;
  set: Set;
  request: RefObject<number>;
}) {
  useLocale();
  const Button = props.compact ? ScheduleButton : Action;
  const Input = props.compact ? ScheduleField : Field;
  // 외부 페이지의 원문을 표시하지 않고 검증한 후보만 보여준다.
  return (
    <View style={props.compact ? { gap: 12 } : styles.card}>
      {!props.compact && (
        <Text style={styles.title}>{t('Google Maps 공유 장소 가져오기')}</Text>
      )}
      <Text style={props.compact ? schedule.meta : styles.subtitle}>
        {t(
          '저장한 장소에서 공유 → 링크 복사 후 붙여 넣어 주세요. 장소 하나씩 여행에 추가할 수 있어요.',
        )}
      </Text>
      <Input
        label={t('Google Maps 공유 링크')}
        value={state.text}
        onChange={(text) => {
          // 입력 변경은 진행 중인 이전 요청을 무효화한다.
          return void Promise.resolve(nextRequest(request)).then(() => {
            // 최신 링크의 미리보기는 새 확인을 요청한다.
            return patch(set, {
              text,
              preview: null,
              added: false,
              busy: false,
              error: '',
            });
          });
        }}
      />
      <Button
        label={state.busy ? t('링크 확인 중…') : t('공유 링크 확인')}
        disabled={props.disabled || state.busy || !state.text.trim()}
        onPress={() => {
          // 현재 링크의 후보를 조회한다.
          return importLink(props, state, set, request, nextRequest(request));
        }}
      />
      {state.preview && (
        <>
          <Text style={styles.title}>
            {state.preview.query || t('지도에서 고른 위치')}
          </Text>
          {state.preview.address ? (
            <Text style={styles.subtitle}>{state.preview.address}</Text>
          ) : null}
          <Button
            label={t('이 장소를 일정에 넣기')}
            disabled={props.disabled}
            onPress={() => {
              // 게스트는 Google 장소 상세를 조회할 수 없어 이름과 위치만 넣는다.
              const guest =
                useTripStore.getState().currentUser?.authProvider === 'guest';
              props.onImport(
                guest
                  ? { ...state.preview!, googlePlaceId: '' }
                  : state.preview!,
              );
              patch(set, { added: true });
            }}
          />
          {state.added ? (
            <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
              {state.preview.query
                ? t('일정에 넣었어요. 날짜를 확인하고 저장해 주세요.')
                : t('위치를 넣었어요. 일정 제목을 입력하고 저장해 주세요.')}
            </Text>
          ) : null}
        </>
      )}
      {state.error && (
        <Text style={styles.error} accessibilityRole="alert">
          {t(state.error)}
        </Text>
      )}
    </View>
  );
}

// 팝업별 공유 링크 상태를 분리한다.
export default function SharedPlaceInput(props: Props) {
  useLocale();
  // 기존 편집 팝업의 생명주기와 같은 상태를 사용한다.
  return (
    <SharedPlaceState
      props={props}
      statePair={useState<State>({
        text: props.initialText || '',
        busy: false,
        error: '',
        preview: null,
        added: false,
      })}
      request={useRef(0)}
    />
  );
}

// 상태 훅을 공유 입력 화면에 연결한다.
function SharedPlaceState({
  props,
  statePair: [state, set],
  request,
}: {
  props: Props;
  statePair: [State, Set];
  request: RefObject<number>;
}) {
  useLocale();
  // 가져오기 후보는 서버 DB에 자동 저장하지 않는다.
  return (
    useEffect(() => {
      // 화면 해제 후 완료되는 이전 링크 요청은 상태를 변경할 수 없게 한다.
      return () => {
        // 기존 네트워크 요청의 시간 제한은 유지하고 응답 적용 권한만 끝낸다.
        return void nextRequest(request);
      };
    }, [request]),
    (
      <SharedPlaceView
        props={props}
        state={state}
        set={set}
        request={request}
      />
    )
  );
}
