import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import { ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Dispatch, SetStateAction } from 'react';
import { useRouter } from 'expo-router';
import Text from '@/components/ui/AppText';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import DesignInput from '@/components/ui/DesignInput';
import MyTripsButton from './MyTripsButton';
import {
  myTripFilters,
  type MyTripFilter,
  type MyTripSort,
} from '../model/myTripsModel';
import {
  myTripsStyles as s,
  myTripsColors as c,
} from '../styles/myTripsStyles';

export type MyTripsSelection = {
  filter: MyTripFilter;
  search: string;
  sort: MyTripSort;
  searching: boolean;
};
export type MyTripsSelectionState = [
  MyTripsSelection,
  Dispatch<SetStateAction<MyTripsSelection>>,
];

// 내 여행의 표준 헤더 제목과 검색·새 여행 행동을 함께 표시한다.
export function MyTripsHeader({
  selectionState: [selection, setSelection],
}: {
  selectionState: MyTripsSelectionState;
}) {
  useLocale();
  const router = useRouter();
  return (
    <ScreenHeader
      title={t('내 여행')}
      actions={[
        {
          icon: 'search',
          label: t('여행 검색 열기'),
          expanded: selection.searching,
          onPress: () => {
            // 검색 창만 전환하고 기존 검색 조건은 유지한다.
            return setSelection({
              ...selection,
              searching: !selection.searching,
            });
          },
        },
        {
          icon: 'add',
          label: t('새 여행 만들기'),
          onPress: () => {
            // 기존 여행 작성 화면을 연다.
            return router.push('/new-trip');
          },
        },
      ]}
    />
  );
}

// 비어 있는 목록에서도 같은 상태 선택 위치를 유지한다.
export function MyTripsControls({
  empty,
  selectionState: [selection, setSelection],
}: {
  empty: boolean;
  selectionState: MyTripsSelectionState;
}) {
  useLocale();
  // 검색·정렬 동작은 원본 데이터를 바꾸지 않는다.
  if (empty) return null;
  return (
    <View style={s.section}>
      {selection.searching && (
        <View style={s.search}>
          <Ionicons name="search-outline" size={20} color={c.muted} />
          <DesignInput
            accessibilityLabel={t('여행 검색')}
            placeholder={t('여행 제목, 도시, 국가 검색')}
            value={selection.search}
            style={s.input}
            onChangeText={(search) => {
              /* 필터·정렬을 유지한 채 입력한 여행만 찾는다. */ return setSelection(
                { ...selection, search },
              );
            }}
          />
          <MyTripsButton
            label={t('검색어 지우기')}
            style={s.iconButton}
            onPress={() => {
              /* 다른 선택은 바꾸지 않는다. */ return setSelection({
                ...selection,
                search: '',
              });
            }}
          >
            <Ionicons name="close-circle-outline" size={20} color={c.muted} />
          </MyTripsButton>
        </View>
      )}
      <View style={s.filterRow}>
        <ScrollView
          horizontal
          style={s.filterScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.filters}
          accessibilityLabel={t('여행 상태 필터')}
        >
          {myTripFilters.map(([filter, label]) => (
            <MyTripsButton
              key={filter}
              label={t('{p0} 여행 필터', { p0: t(label) })}
              compact
              selected={selection.filter === filter}
              style={[s.chip, selection.filter === filter && s.selectedChip]}
              onPress={() => {
                /* 날짜로 계산한 상태 그룹만 바꾸고 검색·정렬은 유지한다. */ return setSelection(
                  { ...selection, filter },
                );
              }}
            >
              <Text
                style={[
                  s.chipText,
                  selection.filter === filter && s.selectedChipText,
                ]}
              >
                {t(label)}
              </Text>
            </MyTripsButton>
          ))}
          <MyTripsButton
            label={t('여행 정렬 변경')}
            compact
            style={[s.chip, { paddingHorizontal: 8 }]}
            onPress={() => {
              // 실제 출발일을 기준으로 오름·내림차순을 바꾼다.
              return setSelection({
                ...selection,
                sort: selection.sort === 'recent' ? 'departure' : 'recent',
              });
            }}
          >
            <View style={s.row}>
              <Ionicons
                name="swap-vertical-outline"
                size={16}
                color={c.muted}
              />
              <Text style={s.chipText}>
                {selection.sort === 'recent' ? t('최근 출발순') : t('출발일순')}
              </Text>
            </View>
          </MyTripsButton>
        </ScrollView>
      </View>
    </View>
  );
}
