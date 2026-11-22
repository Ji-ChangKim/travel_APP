import { placeName, t } from '@/features/localization/translate';
import { colors } from '@/constants/theme';
import { useLocale } from '@/features/localization/localeState';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { foundationQueryKey } from '@wherego/api-client';
import { useRouter, useIsFocused } from 'expo-router';
import Text from '@/components/ui/AppText';
import PhotoScrim from '@/components/ui/PhotoScrim';
import type { CommunityPost } from '@wherego/domain';
import MyTripsButton from './MyTripsButton';
import CommunityPhoto from '../../community/ui/CommunityPhoto';
import CommunityImportButton from '../../community/ui/CommunityImportButton';
import { loadCommunity } from '../../community/manager/communityService';
import { communityFeedPeriod } from '../../community/model/communityFeedCard';
import { cityGuides, cityPhotoCredit } from '../../community/model/cityGuides';
import {
  myTripsStyles as s,
  myTripsColors as c,
} from '../styles/myTripsStyles';

// 개인 여행이 실제로 비어 있을 때만 첫 여행과 실제 공개 일정을 안내한다.
export default function MyTripsEmpty({ userId }: { userId: string }) {
  useLocale();
  const router = useRouter();
  return (
    <View style={s.section} testID="my-trips-empty">
      <View style={s.emptyHero}>
        <Image
          accessible={false}
          source={cityGuides.danang.photo}
          style={s.coverImage}
          resizeMode="cover"
        />
        <PhotoScrim id="my-trips-empty-scrim" />
        <Text style={s.emptyHeroCredit} numberOfLines={1}>
          {t('사진:')} {cityPhotoCredit('danang').author} ·{' '}
          {cityPhotoCredit('danang').license}
        </Text>
        <Text accessibilityRole="header" style={[s.coverTitle, s.inverse]}>
          {t('아직 등록된 여행이 없어요')}
        </Text>
        <MyTripsButton
          label={t('새 여행 계획 만들기')}
          onPress={() => {
            /* 기존 목적지·날짜 입력 화면으로 이동한다. */ return router.push(
              '/new-trip',
            );
          }}
          style={[s.action, s.primary]}
        >
          <Ionicons name="add" size={20} color={colors.actionForeground} />
          <Text style={[s.actionText, s.primaryText]}>
            {t('새 여행 계획 만들기')}
          </Text>
        </MyTripsButton>
      </View>
      <MyTripsInspiration userId={userId} />
    </View>
  );
}

// 비어 있는 추천 목록을 시안의 예제 도시·사진·인기 수치로 채우지 않는다.
function MyTripsInspiration({ userId }: { userId: string }) {
  useLocale();
  // 홈·발자국과 같은 공개 응답과 차단 규칙을 사용한다.
  const focused = useIsFocused();
  const router = useRouter();
  const query = useQuery({
    queryKey: foundationQueryKey(userId || 'public', 'home-community'),
    enabled: focused,
    retry: false,
    queryFn: ({ signal }) => {
      /* 실제 공개된 글만 읽는다. */ return loadCommunity(
        userId,
        0,
        {},
        signal,
      );
    },
  });
  return (
    <View style={s.section} testID="my-trips-inspiration">
      <View style={s.wrapRow}>
        <View style={s.heading}>
          <Text accessibilityRole="header" style={s.title}>
            {t('다른 여행자의 발자국 둘러보기')}
          </Text>
        </View>
        <MyTripsButton
          label={t('발자국 더보기')}
          style={s.iconButton}
          onPress={() => {
            /* 별도 예제 목록 없이 기존 공개 화면을 연다. */ return router.push(
              '/(tabs)/footprints',
            );
          }}
        >
          <Text style={s.strongCaption}>{t('더보기 ›')}</Text>
        </MyTripsButton>
      </View>
      {query.isPending ? (
        <Text style={s.body}>{t('공개된 일정을 불러오는 중이에요.')}</Text>
      ) : query.isError ? (
        <View style={s.panel}>
          <Text style={s.body}>{t('공개된 일정을 불러오지 못했어요.')}</Text>
          <MyTripsButton
            label={t('공개 일정 다시 불러오기')}
            style={s.action}
            onPress={() => {
              /* 실패한 공개 조회만 다시 시도한다. */ return void query.refetch();
            }}
          >
            <Text style={s.actionText}>{t('다시 불러오기')}</Text>
          </MyTripsButton>
        </View>
      ) : query.data?.length ? (
        query.data
          .slice(0, 2)
          .map((post) => <InspirationCard key={post.id} post={post} />)
      ) : (
        <Text style={s.body}>
          {t('아직 공개된 일정이 없어요. 나만의 여행부터 시작해 보세요.')}
        </Text>
      )}
    </View>
  );
}

// 실제 게시물의 표지·장소 수·기간만 작은 추천 카드로 표시한다.
function InspirationCard({ post }: { post: CommunityPost }) {
  useLocale();
  // 실제 담기와 원본 상세 보기를 각각 제공한다.
  const router = useRouter();
  return (
    <View style={s.inspiration} testID={`my-trip-inspiration-${post.id}`}>
      <View style={s.row}>
        <View style={s.thumbnail}>
          {post.photoPaths[0] ? (
            <CommunityPhoto
              path={post.photoPaths[0]}
              coverHeight={80}
              edgeToEdge
            />
          ) : (
            <Ionicons name="map-outline" size={28} color={c.muted} />
          )}
        </View>
        <View style={[s.heading, s.flex]}>
          <Text style={s.caption}>
            {[post.snapshot.country, post.snapshot.city]
              .filter(Boolean)
              .map(placeName)
              .join(' · ')}{' '}
            · {communityFeedPeriod(post.snapshot)}
          </Text>
          <Text style={s.caption}>
            {t('장소')}{' '}
            {
              post.snapshot.itinerary.filter((item) => item.type === 'PLACE')
                .length
            }
            {t('곳')}
          </Text>
          <Text style={[s.body, { color: c.ink, fontWeight: '700' }]}>
            {post.title}
          </Text>
        </View>
      </View>
      <MyTripsButton
        label={t('{p0} 공개 일정 보기', { p0: post.title })}
        style={s.action}
        onPress={() => {
          /* 새 여행을 만들거나 공개 상태를 바꾸지 않는다. */ return router.push(
            `/community/${post.id}`,
          );
        }}
      >
        <Ionicons name="map-outline" size={16} color={c.primary} />
        <Text style={s.strongCaption}>{t('발자국 일정 보기')}</Text>
      </MyTripsButton>
      <CommunityImportButton postId={post.id} />
    </View>
  );
}
