import { useMemo, useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import Svg, { Line } from 'react-native-svg';
import type { WorkspaceSchedule } from '@wherego/domain';
import AppText from '@/components/ui/AppText';
import {
  colorToken,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { overviewMap } from '../model/overviewMap';
import { adjacentMapVisits } from '../model/mapVisitOrder';
import { overviewMapImages } from './overviewMapImages';
import PlannerMapCanvas from './PlannerMapCanvas';
import MapPreviewAction from './MapPreviewAction';
import words from './overviewMapCopy.json';

export default function TripOverviewMap({
  city,
  country,
  visits,
  selectedId,
  onSelect,
  onExpand,
  expanded = false,
}: {
  city: string;
  country: string;
  visits: WorkspaceSchedule[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onExpand?: () => void;
  expanded?: boolean;
}) {
  const [width, setWidth] = useState(350);
  const [creditHeight, setCreditHeight] = useState(48);
  const height = Math.max(expanded ? 320 : 164, creditHeight + 112);
  const { color, mode } = useTransitTheme();
  const c = words[useLocale()];
  const geo = useMemo(
    () => overviewMap(city, country, visits, width, height, creditHeight),
    [city, country, visits, width, height, creditHeight],
  );
  const hasGoogle = visits.some((v) => v.googlePlaceId);
  const lines = adjacentMapVisits(geo.pins);
  if (
    Platform.OS === 'android' &&
    Constants.expoConfig?.extra?.androidMapsEnabled &&
    visits.some((v) => v.googlePlaceId && v.location)
  ) {
    return (
      <View>
        <View style={{ height }}>
          <PlannerMapCanvas
            visits={visits}
            selectedId={selectedId}
            onSelect={onSelect}
            onMapPress={onExpand}
            compact
          />
        </View>
        {visits.some((v, i) => v.location && visits[i - 1]?.location) ? (
          <AppText variant="caption" style={{ color: color.secondary }}>
            {c.order}
          </AppText>
        ) : null}
      </View>
    );
  }
  const label = geo.named ? city : geo.key === 'world' ? c.world : c.region;
  return (
    <View>
      <View
        onLayout={(e) => {
          const actual = e.nativeEvent.layout.width;
          if (actual > 56) setWidth(actual);
        }}
        style={[
          s.canvas,
          {
            height,
            backgroundColor: colorToken(`semantic.${mode}.color.map.water`),
          },
        ]}
      >
        <Image
          accessible
          accessibilityLabel={`${c.map} · ${label}`}
          source={overviewMapImages[geo.key]}
          fadeDuration={0}
          resizeMode="stretch"
          style={[s.image, geo.image]}
        />
        {lines.length ? (
          <Svg
            accessible={false}
            pointerEvents="none"
            width="100%"
            height="100%"
            style={s.image}
          >
            {lines.map(({ from, to }) => (
              <Line
                key={from.id}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={colorToken('primitive.color.teal.700')}
                strokeOpacity={0.74}
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray={[1, 5]}
              />
            ))}
          </Svg>
        ) : null}
        {geo.cityCenter ? (
          <View
            pointerEvents="none"
            style={[s.center, { bottom: creditHeight }]}
          >
            <View
              style={[
                s.cityDot,
                { backgroundColor: colorToken('primitive.color.teal.700') },
              ]}
            />
            <AppText variant="caption" style={s.cityLabel}>
              {city}
            </AppText>
          </View>
        ) : null}
        <MapPreviewAction onExpand={onExpand} accessibilityLabel={c.expand} />
        {geo.pins.map((pin) => (
          <Pressable
            key={pin.id}
            accessibilityRole="button"
            accessibilityLabel={`${pin.ordinal}. ${pin.title}`}
            accessibilityState={{ selected: pin.id === selectedId }}
            testID={`overview-map-stop-${pin.ordinal}`}
            onPress={() => onSelect(pin.id)}
            style={[
              s.hit,
              {
                left: pin.x - 24,
                top: pin.y - 24,
                zIndex: pin.id === selectedId ? 2 : 1,
              },
            ]}
          >
            <View
              style={[
                s.pin,
                {
                  backgroundColor:
                    pin.id === selectedId
                      ? colorToken('primitive.color.teal.800')
                      : colorToken('primitive.color.teal.600'),
                },
              ]}
            >
              <AppText variant="caption" style={s.ordinal}>
                {pin.ordinal}
              </AppText>
            </View>
          </Pressable>
        ))}
        <View
          testID="overview-map-credits"
          onLayout={(event) =>
            setCreditHeight(Math.ceil(event.nativeEvent.layout.height))
          }
          style={s.credit}
          pointerEvents="box-none"
        >
          {lines.length ? (
            <AppText variant="caption" style={[s.legend, s.creditText]}>
              {c.order}
            </AppText>
          ) : null}
          <View style={s.creditLinks}>
            <MapCredit name="OpenMapTiles" url="https://openmaptiles.org/" />
            <MapCredit
              name="OpenStreetMap"
              url="https://www.openstreetmap.org/copyright"
            />
          </View>
        </View>
      </View>
      {hasGoogle || (geo.key === 'world' && !geo.pins.length) ? (
        <AppText variant="caption" style={{ color: color.secondary }}>
          {hasGoogle ? c.google : c.add}
        </AppText>
      ) : null}
    </View>
  );
}

function MapCredit({ name, url }: { name: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      onPress={() => void Linking.openURL(url)}
      style={s.creditTarget}
    >
      <AppText variant="caption" style={s.creditText}>
        © {name}
      </AppText>
    </Pressable>
  );
}

const s = StyleSheet.create({
  legend: { marginRight: 'auto' },
  creditText: {
    color: '#173a37',
    fontSize: 12,
    lineHeight: 16,
    backgroundColor: '#fffffff0',
    paddingHorizontal: transitSpace[1],
  },
  creditTarget: {
    minHeight: 48,
    minWidth: 48,
    maxWidth: '100%',
    justifyContent: 'flex-end',
  },
  creditLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    columnGap: transitSpace[2],
    justifyContent: 'flex-end',
  },
  canvas: { position: 'relative', overflow: 'hidden' },
  image: { position: 'absolute' },
  center: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cityDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  cityLabel: {
    marginTop: transitSpace[10],
    color: '#173a37',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    backgroundColor: '#ffffffed',
    borderRadius: 5,
    paddingHorizontal: transitSpace[1],
  },
  pin: {
    minWidth: 28,
    minHeight: 28,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: transitSpace[1],
  },
  ordinal: {
    fontSize: 14,
    lineHeight: 20,
    color: '#ffffff',
    fontWeight: '700',
  },
  hit: {
    position: 'absolute',
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  credit: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: transitSpace[2],
    justifyContent: 'flex-end',
    paddingHorizontal: transitSpace[2],
  },
});
