import { getLocale, useLocale } from '@/features/localization/localeState';
import { placeName, t } from '@/features/localization/translate';
import { countryCities } from '../model/destinationCatalog';
import TextInput from '@/components/ui/DesignInput';
import Text from '@/components/ui/AppText';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import DesignButton from '@/components/ui/DesignButton';
import { colors } from '@/constants/theme';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action } from '../../shared/ui/ui';
import { styles } from '../../hub/styles/workspaceStyles';

import { searchCountries, countryInputError } from '../model/countries';
import { useFormScope } from '../../shared/ui/InputFeedback';
import { countryRegion, matchesDestination } from '../model/countryRegions';

interface Props {
  kind: 'country' | 'city';
  country: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

// 나라와 도시의 직접 입력과 목록 검색을 하나의 입력란으로 연결한다.
export default function DestinationPicker({
  kind,
  country,
  onSelect,
  onClose,
}: Props) {
  useLocale();
  // 대륙과 지역은 목록 탐색 상태이며 선택한 여행지를 바꾸지 않는다.
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState('아시아');
  const [region, setRegion] = useState('');
  const locked = useFormScope().locked;
  const countries = searchCountries(query);
  const continents = [
    ...new Set(
      searchCountries('').map((item) => {
        // 정책을 통과한 국가만 대륙 탐색에 포함한다.
        return countryRegion(item.code).continent;
      }),
    ),
  ];
  const regions = [
    ...new Set(
      searchCountries('')
        .filter((item) => {
          // 선택 대륙에 속한 지역만 표시한다.
          return countryRegion(item.code).continent === continent;
        })
        .map((item) => {
          // 지역 이름의 중복을 제거한다.
          return countryRegion(item.code).region;
        }),
    ),
  ];
  const visible = countries
    .filter((item) => {
      // 직접 입력 중에는 대륙 필터를 넘어 모든 나라를 찾는다.
      return (
        Boolean(query.trim()) ||
        (countryRegion(item.code).continent === continent &&
          (!region || countryRegion(item.code).region === region))
      );
    })
    .sort((left, right) => {
      // 화면에 보이는 언어의 이름 순서로 나라를 찾기 쉽게 한다.
      return placeName(left.country).localeCompare(
        placeName(right.country),
        getLocale(),
      );
    });
  const cities = (countryCities[country] || []).filter((city) => {
    // 도시에도 같은 초성 검색을 적용한다.
    return matchesDestination(`${city} ${placeName(city)}`, query);
  });
  const error = kind === 'country' ? t(countryInputError(query)) : '';
  return (
    <>
      <SafeAreaView style={s.screen}>
        <ScreenHeader
          inset={false}
          title={
            kind === 'country'
              ? t('나라 선택')
              : t('{p0} · 도시 선택', { p0: country })
          }
          backLabel={t('선택 닫기')}
          onBack={onClose}
          disabled={locked}
        />
        <TextInput
          editable={!locked}
          accessibilityLabel={t('{p0} 직접 입력', {
            p0: kind === 'country' ? '나라' : '도시',
          })}
          placeholder={t('직접 입력하기')}
          placeholderTextColor={colors.muted}
          style={styles.input}
          value={query}
          maxLength={50}
          onChangeText={setQuery}
          autoCapitalize="none"
        />
        {kind === 'country' && !query.trim() ? (
          <>
            <ScrollView
              testID="country-continent-filter"
              horizontal
              style={s.filters}
              contentContainerStyle={{ gap: 8 }}
            >
              {continents.map((name) => (
                <Action
                  key={name}
                  label={name}
                  size="chip"
                  selected={continent === name}
                  selectionStyle="fill"
                  onPress={() => {
                    // 대륙을 바꾸면 이전 지역 필터를 해제한다.
                    return void (setContinent(name), setRegion(''));
                  }}
                />
              ))}
            </ScrollView>
            <ScrollView
              testID="country-region-filter"
              horizontal
              style={s.filters}
              contentContainerStyle={{ gap: 8 }}
            >
              <Action
                label={t('전체 지역')}
                size="chip"
                selected={!region}
                selectionStyle="fill"
                onPress={() => {
                  // 선택 대륙 전체의 나라를 표시한다.
                  return setRegion('');
                }}
              />
              {regions.map((name) => (
                <Action
                  key={name}
                  label={name}
                  size="chip"
                  selected={region === name}
                  selectionStyle="fill"
                  onPress={() => {
                    // 지역 필터만 변경한다.
                    return setRegion(name);
                  }}
                />
              ))}
            </ScrollView>
          </>
        ) : null}
        {kind === 'city' ? (
          <Action
            label={t('도시 없이 진행')}
            onPress={() => {
              // 도시가 없어도 국가와 여행 기간으로 계속 진행한다.
              return onSelect('');
            }}
          />
        ) : null}
        <ScrollView
          style={s.results}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.list}
        >
          {kind === 'country'
            ? visible.map((item) => (
                <View key={item.code} style={styles.card}>
                  <DesignButton
                    label={placeName(item.country)}
                    disabled={locked}
                    onPress={() => {
                      /* 정식 국가 이름 하나만 입력에 적용한다. */ return onSelect(
                        item.country,
                      );
                    }}
                  />
                  <Text style={styles.subtitle}>
                    {t(countryRegion(item.code).continent)} ·{' '}
                    {t(countryRegion(item.code).region)}
                  </Text>
                </View>
              ))
            : cities.map((city) => (
                <Action
                  key={city}
                  label={placeName(city)}
                  onPress={() => {
                    // 선택한 도시만 적용한다.
                    return onSelect(city);
                  }}
                />
              ))}
          {query.trim() &&
          !(kind === 'country' ? visible.length : cities.length) &&
          !/^[ㄱ-ㅎ\s]+$/.test(query) ? (
            <Action
              label={t('입력한 이름 적용')}
              disabled={locked || Boolean(error)}
              variant="primary"
              onPress={() => {
                // 목록에 없는 이름도 입력 길이와 기존 국가 정책을 지킨다.
                return onSelect(query.trim());
              }}
            />
          ) : null}
          {kind === 'city' && !cities.length && !query ? (
            <Text style={styles.subtitle}>
              {t('도시를 비워 두거나 위에 이름을 입력해 주세요.')}
            </Text>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {t(error)}
            </Text>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
    backgroundColor: colors.background,
  },
  list: { paddingBottom: 24, gap: 8 },
  // 목록이 길어져도 두 필터 행의 터치 영역과 글자를 줄이지 않는다.
  filters: { flexGrow: 0, flexShrink: 0 },
  results: { flex: 1, minHeight: 0 },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  optionText: { color: colors.text, fontSize: 16 },
});
