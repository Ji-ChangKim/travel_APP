import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DiscoveryCity } from '@wherego/validation';
import AppText from '@/components/ui/AppText';
import ActionSheet from '@/components/ui/ActionSheet';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import type { TripCountdown } from '../model/tripGroups';
import { cityNames, type CityKey, type MyCity } from '../model/cityCatalog';
import { PlannerButton } from './PlannerUi';

const circleSize = transitSpace[16] + transitSpace[8];

function countdownLabel(countdown: TripCountdown): string | null {
  if (!countdown) return null;
  if (countdown.kind === 'before') return tp('dDay', countdown.days);
  return tp(countdown.kind === 'today' ? 'departToday' : 'travelling');
}

// 원형 도시 카드. 소개 API 사진이 있으면 사진, 없으면 도시 이름 첫 글자를 보여 준다.
function CityCircle({
  name,
  caption,
  imageUrl,
  badge,
  testID,
  onPress,
}: {
  name: string;
  caption?: string;
  imageUrl?: string;
  badge?: string | null;
  testID?: string;
  onPress: () => void;
}) {
  const { color } = useTransitTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[name, caption, badge].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [s.cityItem, pressed && { opacity: 0.7 }]}
    >
      <View>
        <View
          accessible={false}
          style={[s.circle, { backgroundColor: color.inverse }]}
        >
          {imageUrl ? (
            <Image
              source={{ uri: imageUrl }}
              resizeMode="cover"
              style={s.circleImage}
            />
          ) : (
            <AppText style={[s.initial, { color: color.onInverse }]}>
              {name.slice(0, 1)}
            </AppText>
          )}
        </View>
        {badge ? (
          <View
            accessible={false}
            style={[
              s.badge,
              { backgroundColor: color.primary, borderColor: color.canvas },
            ]}
          >
            <AppText style={[s.badgeText, { color: color.onPrimary }]}>
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText numberOfLines={1} style={[s.cityName, { color: color.text }]}>
        {name}
      </AppText>
      {caption ? (
        <AppText
          numberOfLines={1}
          style={[s.cityCaption, { color: color.secondary }]}
        >
          {caption}
        </AppText>
      ) : null}
    </Pressable>
  );
}

// '나의 도시': 저장한 여행의 도시와 D-day, 끝에 새 여행 만들기.
export function MyCityRow({
  cities,
  images,
  onOpenTrip,
  onCreate,
}: {
  cities: MyCity[];
  images: Partial<Record<CityKey, string>>;
  onOpenTrip: (tripId: string) => void;
  onCreate: () => void;
}) {
  const language = useLocale();
  const { color } = useTransitTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.row}
      contentContainerStyle={s.rowContent}
      testID="home-my-cities"
    >
      {cities.map((item) => (
        <CityCircle
          key={`${item.country}|${item.city}`}
          name={item.key ? cityNames[item.key][language] : item.city}
          caption={item.trip.title}
          imageUrl={item.key ? images[item.key] : undefined}
          badge={countdownLabel(item.countdown)}
          onPress={() => onOpenTrip(item.trip.id)}
        />
      ))}
      <Pressable
        testID="home-city-create"
        accessibilityRole="button"
        accessibilityLabel={tp('newTrip')}
        onPress={onCreate}
        style={({ pressed }) => [s.cityItem, pressed && { opacity: 0.7 }]}
      >
        <View
          accessible={false}
          style={[
            s.circle,
            s.addCircle,
            { borderColor: color.control, backgroundColor: color.surface },
          ]}
        >
          <Ionicons
            name="add"
            size={numberToken('primitive.dimension.iconLarge')}
            color={color.link}
          />
        </View>
        <AppText numberOfLines={1} style={[s.cityName, { color: color.text }]}>
          {tp('newTrip')}
        </AppText>
      </Pressable>
    </ScrollView>
  );
}

// '인기 도시': 소개 API의 도시를 사진과 함께 보여 준다.
export function PopularCityRow({
  cities,
  onOpen,
}: {
  cities: DiscoveryCity[];
  onOpen: (city: DiscoveryCity) => void;
}) {
  const language = useLocale();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.row}
      contentContainerStyle={s.rowContent}
      testID="home-popular-cities"
    >
      {cities.map((city) => (
        <CityCircle
          key={city.key}
          testID={`home-popular-${city.key}`}
          name={cityNames[city.key as CityKey][language]}
          imageUrl={city.image?.url}
          onPress={() => onOpen(city)}
        />
      ))}
    </ScrollView>
  );
}

// 위키백과 원문의 편집 표시([*])와 겹친 공백을 지운다.
function cleanExcerpt(text: string): string {
  return text.replace(/[*]/g, '').replace(/s{2,}/g, ' ').trim();
}

// 인기 도시를 누르면 사진·소개·출처와 여행 만들기를 보여 준다.
// 소개 문구는 한국어 위키백과 원문이라 한국어 화면에서만 보여 준다.
export function CitySheet({
  city,
  onClose,
  onCreate,
}: {
  city: DiscoveryCity | null;
  onClose: () => void;
  onCreate: () => void;
}) {
  const language = useLocale();
  const { color } = useTransitTheme();
  const name = city ? cityNames[city.key as CityKey][language] : '';
  return (
    <ActionSheet visible={Boolean(city)} title={name} onClose={onClose}>
      {city?.image ? (
        <View style={s.sheetImageFrame}>
          <Image
            source={{ uri: city.image.url }}
            resizeMode="cover"
            style={s.sheetImage}
            accessibilityLabel={name}
          />
        </View>
      ) : null}
      {city && language === 'ko' ? (
        <AppText
          numberOfLines={5}
          style={[s.excerpt, { color: color.secondary }]}
        >
          {cleanExcerpt(city.excerpt)}
        </AppText>
      ) : null}
      {city?.image ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(city.image!.licenseUrl)}
          style={s.credit}
        >
          <AppText style={[s.creditText, { color: color.secondary }]}>
            {tp('photoCredit', `${city.image.author} · ${city.image.license}`)}
          </AppText>
        </Pressable>
      ) : null}
      {city && language === 'ko' ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(city.sourceUrl)}
          style={s.credit}
        >
          <AppText style={[s.creditText, { color: color.secondary }]}>
            {tp('wikiSource')}
          </AppText>
        </Pressable>
      ) : null}
      <PlannerButton
        copy="cityCreateTrip"
        icon="add-outline"
        primary
        onPress={onCreate}
      />
    </ActionSheet>
  );
}

const s = StyleSheet.create({
  // 가로 스크롤이 웹에서 세로로 늘어나지 않게 내용 높이로 고정한다.
  row: { flexGrow: 0 },
  rowContent: { gap: transitSpace[4], paddingVertical: transitSpace[1] },
  cityItem: {
    width: circleSize,
    alignItems: 'center',
    gap: transitSpace[1],
  },
  circle: {
    width: circleSize,
    height: circleSize,
    borderRadius: transitRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  addCircle: {
    borderWidth: numberToken('primitive.border.selected'),
    borderStyle: 'dashed',
  },
  circleImage: { width: '100%', height: '100%' },
  initial: {
    fontSize: transitType.title.fontSize,
    lineHeight: transitType.title.lineHeight,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    right: -transitSpace[1],
    bottom: 0,
    minWidth: transitSpace[10],
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[1] / 2,
    borderRadius: transitRadius.pill,
    borderWidth: transitSpace[1] / 2,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: transitType.labelSmall.fontSize,
    lineHeight: transitType.labelSmall.lineHeight,
    fontWeight: '700',
  },
  cityName: {
    marginTop: transitSpace[1],
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
    fontWeight: '700',
    textAlign: 'center',
  },
  cityCaption: {
    fontSize: transitType.caption.fontSize,
    lineHeight: transitType.caption.lineHeight,
    textAlign: 'center',
  },
  sheetImageFrame: {
    borderRadius: transitRadius.card,
    overflow: 'hidden',
    aspectRatio: 16 / 9,
  },
  sheetImage: { width: '100%', height: '100%' },
  excerpt: {
    fontSize: transitType.body.fontSize,
    lineHeight: transitType.body.lineHeight,
  },
  credit: {
    minHeight: numberToken('primitive.dimension.touch'),
    justifyContent: 'center',
  },
  creditText: {
    fontSize: transitType.caption.fontSize,
    lineHeight: transitType.caption.lineHeight,
  },
});
