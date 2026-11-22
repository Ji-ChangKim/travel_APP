import { Ionicons } from '@expo/vector-icons';
import { discoveryDestinations } from '@wherego/domain';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Text from '@/components/ui/AppText';
import DesignButton from '@/components/ui/DesignButton';
import { colors } from '@/constants/theme';
import { placeName, t } from '@/features/localization/translate';
import { cityGuides } from '../../community/model/cityGuides';
import { VERIFIED_COURSES } from '../model/homeConciergeCatalog';
import { homeMenuTones, homeStageStyles as s } from '../styles/homeStageStyles';

// 사진에 겹친 카드에서 여행지와 기간 입력으로 바로 이어 준다.
export function HomeStartCard({
  ready,
  empty,
  onCreate,
}: {
  ready: boolean;
  empty: boolean;
  onCreate: () => void;
}) {
  return (
    <View testID={empty ? 'home-empty' : undefined} style={s.startCard}>
      <View testID="home-journey-start">
        <StartField
          icon="location-outline"
          label={t('여행지')}
          value={t('어디로 떠나시나요?')}
          accessibilityLabel={t('어디로 떠나시나요? 여행지 선택')}
          disabled={!ready}
          onPress={onCreate}
        />
        <View style={s.fieldDivider} />
        <StartField
          icon="calendar-outline"
          label={t('기간')}
          value={t('언제 떠나시나요?')}
          accessibilityLabel={t('언제 떠나시나요? 기간 선택')}
          disabled={!ready}
          onPress={onCreate}
        />
      </View>
      <DesignButton
        label={t('새 여행 만들기')}
        variant="primary"
        disabled={!ready}
        onPress={onCreate}
      />
    </View>
  );
}

// 여행지와 기간 입력칸 한 줄을 표시한다.
function StartField({
  icon,
  label,
  value,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.field, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={22} color={colors.actionPressed} />
      <View style={s.fieldCopy}>
        <Text style={s.fieldLabel}>{label}</Text>
        <Text style={s.fieldValue}>{value}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

// 자주 쓰는 기능을 아이콘 메뉴 한 줄로 모은다.
export function HomeQuickMenu({
  ready,
  hasTrip,
  onCreate,
  onCreateRecord,
  onOpenReceipts,
  onOpenChecklist,
  onOpenSafetyGuide,
}: {
  ready: boolean;
  hasTrip: boolean;
  onCreate: () => void;
  onCreateRecord: () => void;
  onOpenReceipts: () => void;
  onOpenChecklist: () => void;
  onOpenSafetyGuide: () => void;
}) {
  const items: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    name: string;
    tone: keyof typeof homeMenuTones;
    onPress: () => void;
  }[] = [
    hasTrip
      ? {
          icon: 'add',
          label: t('새 여행'),
          name: t('새 여행 만들기'),
          tone: 'coral',
          onPress: onCreate,
        }
      : {
          icon: 'book',
          label: t('여행 기록'),
          name: t('다녀온 여행 기록하기'),
          tone: 'coral',
          onPress: onCreateRecord,
        },
    {
      icon: 'wallet',
      label: t('경비 기록'),
      name: t('기록할 여행 선택'),
      tone: 'info',
      onPress: onOpenReceipts,
    },
    {
      icon: 'checkbox',
      label: t('준비물'),
      name: t('필수 준비물 체크리스트'),
      tone: 'success',
      onPress: onOpenChecklist,
    },
    {
      icon: 'shield-checkmark',
      label: t('현지 안내'),
      name: t('현지 비상/교통 안내'),
      tone: 'warning',
      onPress: onOpenSafetyGuide,
    },
  ];
  return (
    <View style={s.menu} testID="home-quick-menu">
      {items.map((item) => (
        <Pressable
          key={item.name}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          disabled={!ready}
          onPress={item.onPress}
          style={({ pressed }) => [s.menuItem, pressed && { opacity: 0.7 }]}
        >
          <View
            style={[
              s.menuIcon,
              { backgroundColor: homeMenuTones[item.tone].surface },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={26}
              color={homeMenuTones[item.tone].icon}
            />
          </View>
          <Text style={s.menuLabel}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// 앱에 가이드가 있는 도시를 사진으로 보여 준다.
export function HomeCityGrid({
  onOpenGuide,
}: {
  onOpenGuide: (key: string) => void;
}) {
  return (
    <View style={s.section} testID="home-city-grid">
      <Text accessibilityRole="header" style={s.sectionTitle}>
        {t('여행지 둘러보기')}
      </Text>
      <View style={s.cityGrid}>
        {discoveryDestinations.map((city) => (
          <Pressable
            key={city.key}
            accessibilityRole="link"
            accessibilityLabel={t('{p0} 도시 가이드 보기', {
              p0: placeName(city.city),
            })}
            onPress={() => onOpenGuide(city.key)}
            style={({ pressed }) => [s.cityItem, pressed && { opacity: 0.7 }]}
          >
            <View style={s.cityPhoto}>
              <Image
                accessible={false}
                source={cityGuides[city.key].photo}
                style={s.photoFill}
                resizeMode="cover"
              />
            </View>
            <Text style={s.cityName} numberOfLines={1}>
              {placeName(city.city)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// 관광청 자료를 참고한 추천 코스를 사진 카드로 보여 준다.
export function HomeVerifiedCoursesSection({
  onStartCourse,
  onOpenGuide,
}: {
  onStartCourse: (key: string) => void;
  onOpenGuide: (key: string) => void;
}) {
  return (
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>
        {t('추천 코스 둘러보기')}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.courseRow}
      >
        {VERIFIED_COURSES.map((course) => (
          <View key={course.key} style={s.courseCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t(course.title)} ${t('가이드 보기')}`}
              onPress={() => onOpenGuide(course.key)}
            >
              <Image
                accessible={false}
                source={cityGuides[course.key].photo}
                style={s.coursePhoto}
                resizeMode="cover"
              />
              <View style={s.courseBody}>
                <Text style={s.courseTag}>{t(course.cityTag)}</Text>
                <Text style={s.courseTitle} numberOfLines={2}>
                  {t(course.title)}
                </Text>
                <Text style={s.courseSource} numberOfLines={1}>
                  {t(course.sourceLabel)}
                </Text>
              </View>
            </Pressable>
            <View style={s.courseAction}>
              <DesignButton
                label={t('이 도시로 여행 만들기')}
                accessibilityLabel={`${t(course.cityTag)} ${t('이 도시로 여행 만들기')}`}
                variant="quiet"
                onPress={() => onStartCourse(course.key)}
              />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
