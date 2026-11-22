import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import Text from '@/components/ui/AppText';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Action, Field } from '../../shared/ui/ui';
import { styles } from '../../hub/styles/workspaceStyles';

import SharedPlaceInput from './SharedPlaceInput';
import { ScheduleButton, ScheduleField } from './ScheduleControls';
import { scheduleStyles as schedule } from '../styles/scheduleTheme';
import PlaceSearchResults from './PlaceSearchResults';
import type { MapsPlace } from '../manager/mapsLinkImport';

// 직접 검색·외부 지도·공유 링크를 사용자의 선택으로 연결한다.
export default function PlaceSearch({
  userId,
  city,
  disabled,
  onSelect,
  onImport,
  initialShare,
  compact = false,
  value,
  onQueryChange,
  simple = false,
  startExpanded = false,
}: {
  userId: string;
  city: string;
  disabled: boolean;
  onSelect: (placeId: string, authoredTitle: string, category?: string) => void;
  onImport: (place: MapsPlace) => void;
  initialShare?: string;
  compact?: boolean;
  value?: string;
  onQueryChange?: (value: string) => void;
  simple?: boolean;
  startExpanded?: boolean;
}) {
  useLocale();
  // 검색 요청은 명시적으로 검색 버튼을 눌렀을 때만 실행한다.
  const [localQuery, setLocalQuery] = useState('');
  const query = value ?? localQuery;
  const setQuery = onQueryChange || setLocalQuery;
  const Button = compact ? ScheduleButton : Action;
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(
    Boolean(initialShare) || startExpanded || !simple,
  );
  const [otherMethodsOpen, setOtherMethodsOpen] = useState(
    Boolean(initialShare),
  );
  // 외부 지도에서 장소를 확인한 다음 사용자가 일정을 작성한다.
  return (
    <View style={compact ? { gap: 12 } : styles.card}>
      {!compact && (
        <Text style={styles.title} numberOfLines={1}>
          {t('여행할 장소 찾기')}
        </Text>
      )}
      {compact ? (
        <ScheduleField
          label={simple ? '일정 제목' : '장소명 또는 일정 제목'}
          accessibilityLabel="제목"
          value={query}
          onChange={setQuery}
          placeholder={t('방문할 맛집, 명소, 숙소를 검색해 보세요')}
        />
      ) : (
        <Field label="장소 검색어" value={query} onChange={setQuery} />
      )}
      {compact && !simple && !expanded && (
        <ScheduleButton
          label={t('Google Maps로 찾거나 가져오기')}
          onPress={() => {
            // 직접 입력은 기본으로 두고 외부 지도 사용은 선택하게 한다.
            return setExpanded(true);
          }}
        />
      )}
      {!simple && (!compact || expanded) && (
        <>
          <PlaceSearchResults
            key={JSON.stringify([userId, city, query, disabled])}
            userId={userId}
            city={city}
            query={query}
            disabled={disabled}
            compact={compact}
            onSelect={onSelect}
          />
          {compact ? (
            <ScheduleButton
              label={
                otherMethodsOpen
                  ? t('다른 방법으로 추가 접기')
                  : t('다른 방법으로 추가 (Google Maps · 공유 링크)')
              }
              onPress={() => setOtherMethodsOpen((prev) => !prev)}
            />
          ) : null}
          {(!compact || otherMethodsOpen) && (
            <>
              <Button
                label={t('Google Maps에서 찾기')}
                disabled={disabled || !query.trim()}
                onPress={() => {
                  // Maps URL은 앱의 Places API를 호출하지 않는다.
                  return void Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${city} ${query}`.trim())}`,
                  ).catch(() => {
                    // 입력을 유지하며 다시 시도할 수 있도록 안내한다.
                    return setError(
                      '지도를 열지 못했어요. 다시 시도해 주세요.',
                    );
                  });
                }}
              />
              <Text style={compact ? schedule.meta : styles.subtitle}>
                {t(
                  '장소를 확인한 뒤 일정 제목을 입력하고 지도 위치를 선택해 주세요.',
                )}
              </Text>
              <SharedPlaceInput
                userId={userId}
                disabled={disabled}
                initialText={initialShare}
                compact={compact}
                onImport={onImport}
              />
            </>
          )}
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t(error)}
        </Text>
      ) : null}
    </View>
  );
}
