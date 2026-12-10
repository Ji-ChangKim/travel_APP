import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { adjacentMapVisits } from '../model/mapVisitOrder';
import Constants from 'expo-constants';
import { numberToken, useTransitTheme } from '@/constants/transitTheme';
import { PlannerButton, PlannerNotice } from './PlannerUi';
import type { PlannerMapProps } from './PlannerMapCanvas';
import Text from '@/components/ui/AppText';
import type { PlannerCopyKey } from '@/features/localization/plannerCopy';
import { useLocale } from '@/features/localization/localeState';
import mapCopy from './mapLayoutCopy.json';

function MapFallback({
  copy,
  fill,
  compact = false,
  retry,
}: {
  copy: PlannerCopyKey;
  fill: boolean;
  compact?: boolean;
  retry?: () => void;
}) {
  const { color } = useTransitTheme();
  const c = mapCopy[useLocale()];
  const content = (
    <>
      {copy === 'mapUnavailable' ? (
        <PlannerNotice warning>{c.unavailable}</PlannerNotice>
      ) : (
        <PlannerNotice copy={copy} />
      )}
      {retry ? <PlannerButton copy="retry" onPress={retry} /> : null}
    </>
  );
  if (compact)
    return (
      <ScrollView
        style={s.compact}
        contentContainerStyle={[
          s.compactNotice,
          { backgroundColor: color.muted },
        ]}
      >
        {content}
      </ScrollView>
    );
  return (
    <View
      style={[
        fill ? s.fill : s.frame,
        s.fallback,
        { backgroundColor: color.muted },
      ]}
    >
      {content}
    </View>
  );
}

export default function PlannerMapCanvas({
  visits,
  selectedId,
  onSelect,
  onMapPress,
  fill = false,
  compact = false,
}: PlannerMapProps) {
  const { mode, color } = useTransitTheme();
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const located = useMemo(
    () => visits.filter((visit) => visit.location),
    [visits],
  );
  const lastFit = useRef('');
  const first = located[0]?.location;
  useEffect(() => {
    if (!first || loaded) return;
    // SDK 인증 실패에는 별도 오류 콜백이 없어 타일 표시 완료가 없는 상태를 복구 가능한 실패로 안내한다.
    const timer = setTimeout(() => setFailed(true), 12000);
    return () => clearTimeout(timer);
  }, [attempt, loaded, first]);
  useEffect(() => {
    const signature = JSON.stringify(located.map((visit) => visit.location));
    if (ready && located.length && lastFit.current !== signature) {
      lastFit.current = signature;
      map.current?.fitToCoordinates(
        located.map((item) => item.location!),
        {
          edgePadding: { top: fill ? 96 : 48, right: 48, bottom: 48, left: 48 },
          animated: false,
        },
      );
    }
  }, [ready, located, fill]);
  if (!first) return <MapFallback copy="missingLocation" fill={fill} />;
  if (failed)
    return (
      <MapFallback
        copy="mapUnavailable"
        fill={fill}
        compact={compact}
        retry={() => {
          lastFit.current = '';
          setReady(false);
          setLoaded(false);
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      />
    );
  if (Platform.OS === 'ios' && visits.some((visit) => visit.googlePlaceId))
    return <MapFallback copy="mapUnavailable" fill={fill} />;
  if (
    Platform.OS === 'android' &&
    !Constants.expoConfig?.extra?.androidMapsEnabled
  )
    return <MapFallback copy="mapUnavailable" fill={fill} />;
  return (
    <View
      style={[
        compact ? s.compact : fill ? s.fill : s.frame,
        { borderColor: color.border },
      ]}
    >
      <MapView
        key={attempt}
        ref={map}
        style={s.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        userInterfaceStyle={mode}
        initialRegion={{ ...first, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        onMapReady={() => setReady(true)}
        onMapLoaded={() => setLoaded(true)}
        onPress={onMapPress}
        scrollEnabled={!onMapPress}
        zoomEnabled={!onMapPress}
        rotateEnabled={!onMapPress}
        pitchEnabled={!onMapPress}
        toolbarEnabled={false}
      >
        {compact
          ? adjacentMapVisits(
              visits.flatMap((visit, index) =>
                visit.location
                  ? [
                      {
                        id: visit.id,
                        ordinal: index + 1,
                        location: visit.location,
                      },
                    ]
                  : [],
              ),
            ).map(({ from, to }) => (
              <Polyline
                key={from.id}
                coordinates={[from.location, to.location]}
                strokeColor={color.text}
                strokeWidth={2}
                lineDashPattern={[2, 6]}
              />
            ))
          : null}
        {visits.map((visit, index) =>
          visit.location ? (
            <Marker
              key={visit.id}
              coordinate={visit.location}
              title={visit.title}
              description={visit.address || undefined}
              onPress={() => onSelect(visit.id)}
            >
              <View
                accessible
                accessibilityLabel={`${index + 1}. ${visit.title}`}
                style={[
                  s.marker,
                  {
                    backgroundColor:
                      visit.id === selectedId ? color.primary : color.surface,
                    borderColor: color.primary,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 16,
                    lineHeight: 24,
                    fontWeight: '700',
                    color:
                      visit.id === selectedId ? color.onPrimary : color.text,
                  }}
                >
                  {index + 1}
                </Text>
              </View>
            </Marker>
          ) : null,
        )}
      </MapView>
    </View>
  );
}
const s = StyleSheet.create({
  compactNotice: { flexGrow: 1, justifyContent: 'center', padding: 8, gap: 4 },
  compact: { flex: 1, overflow: 'hidden' },
  frame: { height: 320, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  fill: {
    flex: 1,
    minHeight: numberToken('component.mapViewport.minHeight'),
    overflow: 'hidden',
  },
  fallback: { padding: 20, paddingTop: 96, justifyContent: 'center', gap: 16 },
  map: { flex: 1 },
  marker: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
