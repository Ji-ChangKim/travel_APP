import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/theme';
import { discoveryDestinations, type WorkspaceSnapshot } from '@wherego/domain';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import Text from '@/components/ui/AppText';
import DesignButton from '@/components/ui/DesignButton';
import { getLocale, useLocale } from '@/features/localization/localeState';
import { t, tripTitle } from '@/features/localization/translate';
import { useAppAccessibility } from '@/features/accessibility/appAccessibility';
import { useMyTripDetails } from '../../my-trips/manager/useMyTripDetails';
import { usePrivatePhotoQuery } from '../../schedule/manager/usePrivatePhoto';
import { homePalette, homeTravelStyles as s } from '../styles/homeTravelStyles';
import { homeDaysLeft, type HomeTravel } from '../model/homeTravelModel';

export const DESTINATION_PHOTOS: Record<string, any> = {
  osaka: require('../../../../../assets/destinations/osaka.jpg'),
  tokyo: require('../../../../../assets/destinations/tokyo.jpg'),
  danang: require('../../../../../assets/destinations/danang.jpg'),
  bangkok: require('../../../../../assets/destinations/bangkok.jpg'),
  taipei: require('../../../../../assets/destinations/taipei.jpg'),
  singapore: require('../../../../../assets/destinations/singapore.jpg'),
  nagoya: require('../../../../../assets/destinations/nagoya.jpg'),
  shanghai: require('../../../../../assets/destinations/shanghai.jpg'),
};

// 도시 이름이나 여행 제목에서 대표 도시 배경 이미지를 선택한다.
export function getDestinationPhoto(cityOrTitle: string) {
  // 영문·한글 도시 키워드를 소문자로 정규화해 매칭한다.
  const text = cityOrTitle.toLowerCase();
  if (text.includes('오사카') || text.includes('osaka'))
    return DESTINATION_PHOTOS.osaka;
  if (text.includes('도쿄') || text.includes('tokyo'))
    return DESTINATION_PHOTOS.tokyo;
  if (text.includes('다낭') || text.includes('danang'))
    return DESTINATION_PHOTOS.danang;
  if (text.includes('방콕') || text.includes('bangkok'))
    return DESTINATION_PHOTOS.bangkok;
  if (
    text.includes('타이베이') ||
    text.includes('taipei') ||
    text.includes('대만')
  )
    return DESTINATION_PHOTOS.taipei;
  if (text.includes('싱가포르') || text.includes('singapore'))
    return DESTINATION_PHOTOS.singapore;
  if (text.includes('나고야') || text.includes('nagoya'))
    return DESTINATION_PHOTOS.nagoya;
  if (text.includes('상하이') || text.includes('shanghai'))
    return DESTINATION_PHOTOS.shanghai;
  return DESTINATION_PHOTOS.osaka;
}

// 여행의 도시·제목과 일치하는 공식 추천 여행지 가이드를 찾는다.
export function matchDiscoveryDestination(city: string, title: string) {
  // 도시명과 제목을 합쳐 등록된 추천 목적지 키·이름과 대조한다.
  const target = `${city} ${title}`.toLowerCase();
  return discoveryDestinations.find((dest) => {
    // 한글 도시명 또는 영문 키가 포함되면 해당 목적지를 반환한다.
    return (
      target.includes(dest.city.toLowerCase()) ||
      target.includes(dest.key.toLowerCase())
    );
  });
}

// 워크스페이스 스냅샷에서 가장 먼저 실행할 첫 일정을 정렬해 반환한다.
function pickFirstStop(snapshot: WorkspaceSnapshot | undefined) {
  // 스냅샷이나 등록된 세부 일정이 없으면 null을 반환한다.
  if (!snapshot || snapshot.itinerary.length === 0) return null;
  const dayNumberById = new Map(
    snapshot.days.map((day) => {
      // 각 날짜 ID를 DAY 번호에 매핑한다.
      return [day.id, day.dayNumber] as const;
    }),
  );
  const sorted = [...snapshot.itinerary].sort((a, b) => {
    // DAY 번호 오름차순, 동일 DAY 내에서는 정렬 순서 오름차순으로 비교한다.
    return (
      (dayNumberById.get(a.dayId) || 1) - (dayNumberById.get(b.dayId) || 1) ||
      a.sortOrder - b.sortOrder
    );
  });
  const first = sorted[0];
  if (!first) return null;
  return {
    entry: first,
    dayNumber: dayNumberById.get(first.dayId) || 1,
  };
}

// 초안은 복원으로, 서버 여행은 실제 일정과 권한을 확인한 컨시어지 카드로 연결한다.
export default function HomeTravelCard({
  item,
  userId,
  hero = false,
  inTrip = false,
  onOpen,
}: {
  item: HomeTravel;
  userId: string;
  hero?: boolean;
  inTrip?: boolean;
  onOpen?: () => void;
}) {
  useLocale();
  // 라우터·접근성 배율·상세 스냅샷 조회 상태를 준비한다.
  const router = useRouter();
  const large = useAppAccessibility().largeText;
  const query = useMyTripDetails(userId, item.trip ? item.id : '');
  const snapshot = query.isError ? undefined : query.data;
  const photo = snapshot?.media.find((media) => {
    // 대표 커버로 쓸 사진 미디어를 찾는다.
    return media.purpose === 'photo';
  });
  const title = tripTitle(item.title) || t('새 여행 계획');
  const date = item.startDate
    ? [item.startDate, item.endDate].filter(Boolean).join(' ~ ')
    : t('날짜 미정');
  const dDay = homeDaysLeft(item);
  const destinationPhoto = getDestinationPhoto(item.city || item.title || '');

  // 카드를 눌렀을 때 초안이면 이어쓰기, 정식 여행이면 상세 화면으로 이동한다.
  function open() {
    // 상위 닫기 콜백이 있으면 먼저 실행한 뒤 경로를 이동한다.
    onOpen?.();
    router.push(
      item.draft
        ? { pathname: '/new-trip', params: { resume: item.id } }
        : `/trips/${item.id}`,
    );
  }
  const cover = photo ? (
    <HomeTravelPhoto userId={userId} tripId={item.id} mediaId={photo.id} />
  ) : null;

  if (inTrip) {
    return (
      <HomeInTripCard
        item={item}
        embedded={hero}
        title={title}
        date={date}
        dDay={dDay}
        snapshot={snapshot}
        onOpen={open}
        onOpenExpenses={() => {
          // 여행 중·다녀온 뒤 영수증 촬영·업로드 시트로 1단계 진입한다.
          router.push({
            pathname: '/trips/[id]',
            params: { id: item.id, section: 'expenses', receiptCapture: '1' },
          });
        }}
      />
    );
  }

  return (
    <View
      testID={`home-travel-${item.id}`}
      style={hero ? undefined : s.conciergeCard}
    >
      {hero ? (
        <HomeHeroCard
          item={item}
          title={title}
          snapshot={snapshot}
          isError={query.isError}
          onRefetch={() => {
            // 상세 조회가 실패했을 때 다시 요청한다.
            void query.refetch();
          }}
          onOpen={open}
          onOpenMap={() => {
            // 동선 및 티켓 확인을 위해 여행 상세 화면으로 이동한다.
            router.push({
              pathname: '/trips/[id]',
              params: { id: item.id, section: 'map' },
            });
          }}
          onInvite={() => {
            // 동행자 초대 패널로 바로 이동한다.
            router.push({
              pathname: '/trips/[id]',
              params: { id: item.id, section: 'companions' },
            });
          }}
        />
      ) : (
        <View
          style={[
            s.row,
            large && { flexDirection: 'column', alignItems: 'stretch' },
          ]}
        >
          {item.startDate && !item.draft && (
            <View style={[s.image, s.thumb, { overflow: 'hidden' }]}>
              {cover ? (
                cover
              ) : (
                <Image
                  source={destinationPhoto}
                  style={[
                    StyleSheet.absoluteFill,
                    { width: '100%', height: '100%' },
                  ]}
                  resizeMode="cover"
                  accessible={false}
                />
              )}
              <Text style={[s.date, { margin: 8 }]}>
                {homeDaysLeft(item) >= 0
                  ? `D-${homeDaysLeft(item)}`
                  : t('여행 중')}
              </Text>
            </View>
          )}
          <View style={s.copy}>
            <Text style={s.meta}>{date}</Text>
            <Text style={s.rowTitle}>{title}</Text>
            {item.draft && (
              <Text style={s.meta}>{t('계정에 저장한 작성 중인 계획')}</Text>
            )}
            <DesignButton
              label={
                item.draft || !item.startDate
                  ? t('이어서 계획')
                  : t('일정 보기')
              }
              variant="quiet"
              onPress={open}
            />
          </View>
        </View>
      )}
    </View>
  );
}

// 홈 사진에 겹친 카드에서 다가오는 여행의 다음 행동만 보여 준다.
function HomeHeroCard({
  item,
  title,
  snapshot,
  isError,
  onRefetch,
  onOpen,
  onOpenMap,
  onInvite,
}: {
  item: HomeTravel;
  title: string;
  snapshot: WorkspaceSnapshot | undefined;
  isError: boolean;
  onRefetch: () => void;
  onOpen: () => void;
  onOpenMap: () => void;
  onInvite: () => void;
}) {
  const firstStop = pickFirstStop(snapshot);
  const itineraryCount = snapshot?.itinerary.length ?? 0;
  return (
    <>
      <View style={s.conciergeTop}>
        <View style={s.conciergeDateRow}>
          <Text style={[s.conciergeTitle, { flexShrink: 1 }]}>{title}</Text>
          {snapshot?.myRole === 'owner' && (
            <DesignButton
              label={t('친구 초대')}
              variant="quiet"
              size="chip"
              onPress={onInvite}
            />
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            firstStop
              ? `Day ${firstStop.dayNumber} ${firstStop.entry.title}`
              : t('첫 일정 추가하기')
          }
          onPress={onOpen}
          style={({ pressed }) => [
            s.conciergeStepBox,
            pressed && { opacity: 0.9 },
          ]}
        >
          <View style={s.conciergeStepIcon} accessible={false}>
            <Ionicons
              name={firstStop ? 'time-outline' : 'add'}
              size={18}
              color={colors.textLight}
              accessible={false}
            />
          </View>
          <View style={s.conciergeStepBody}>
            <Text style={s.conciergeStepTime}>
              {firstStop
                ? `Day ${firstStop.dayNumber}${
                    firstStop.entry.timeSlot
                      ? ` · ${firstStop.entry.timeSlot}`
                      : ''
                  }`
                : 'Day 1'}
            </Text>
            <Text style={s.conciergeStepTitle} numberOfLines={2}>
              {firstStop ? firstStop.entry.title : t('첫 일정 추가하기')}
            </Text>
          </View>
        </Pressable>
        {item.draft && (
          <Text style={s.meta}>{t('계정에 저장한 작성 중인 계획')}</Text>
        )}
        {isError && (
          <DesignButton
            label={t('여행 정보 다시 불러오기')}
            variant="quiet"
            onPress={onRefetch}
          />
        )}
      </View>

      <View style={s.conciergeBottom}>
        <View style={s.conciergeBtnRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.draft ? t('이어서 계획') : t('일정 보기')}
            style={({ pressed }) => [
              s.conciergePrimaryBtn,
              pressed && { opacity: 0.88 },
            ]}
            onPress={onOpen}
          >
            <Text style={s.conciergePrimaryBtnText} accessible={false}>
              {item.draft
                ? t('이어서 계획')
                : snapshot && itineraryCount === 0
                  ? t('첫 일정 채우기')
                  : t('내 일정 전체보기')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('동선 지도 보기')}
            style={({ pressed }) => [
              s.conciergeSecondaryBtn,
              pressed && { opacity: 0.88 },
            ]}
            onPress={onOpenMap}
          >
            <Ionicons
              name="map-outline"
              size={16}
              color={homePalette.coralDeep}
              accessible={false}
            />
            <Text style={s.conciergeSecondaryBtnText} accessible={false}>
              {t('동선 지도 보기')}
            </Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

// 여행 중인 여정을 현지 진행 컨시어지 및 영수증 즉시 기록 카드로 렌더링한다.
function HomeInTripCard({
  item,
  embedded,
  title,
  date,
  dDay,
  snapshot,
  onOpen,
  onOpenExpenses,
}: {
  item: HomeTravel;
  embedded: boolean;
  title: string;
  date: string;
  dDay: number;
  snapshot: WorkspaceSnapshot | undefined;
  onOpen: () => void;
  onOpenExpenses: () => void;
}) {
  // 경과 일수와 첫 일정·영수증 목록을 계산한다.
  const dayElapsed = Math.max(1, Math.abs(dDay) + 1);
  const receipts = snapshot?.receipts || [];
  const firstStop = pickFirstStop(snapshot);
  return (
    <View
      testID={`home-travel-${item.id}`}
      style={embedded ? undefined : s.conciergeCard}
    >
      <View style={s.conciergeTop}>
        <Text style={s.conciergeTitle}>{title}</Text>
        <Text style={s.conciergeSubText}>{date}</Text>

        <View style={s.conciergeStepBox}>
          <View style={s.conciergeStepIcon} accessible={false}>
            <Ionicons
              name="navigate-outline"
              size={18}
              color="#FFFFFF"
              accessible={false}
            />
          </View>
          <View style={s.conciergeStepBody}>
            <View style={s.conciergeStepTopRow}>
              <Text style={s.conciergeStepTime}>
                {firstStop
                  ? `Day ${firstStop.dayNumber}${
                      firstStop.entry.timeSlot
                        ? ` · ${firstStop.entry.timeSlot}`
                        : ''
                    }`
                  : t('{p0}일차 진행 중', { p0: dayElapsed })}
              </Text>
              <View style={s.conciergeStepTag}>
                <Text style={s.conciergeStepTagText}>
                  {firstStop ? t('진행 동선') : t('영수증 기록')}
                </Text>
              </View>
            </View>
            <Text style={s.conciergeStepTitle} numberOfLines={2}>
              {firstStop
                ? firstStop.entry.title
                : t(
                    '방금 결제한 영수증을 찍어 방문 장소와 지출 내역을 정리해 보세요',
                  )}
            </Text>
          </View>
        </View>
      </View>

      <View style={s.conciergeBottom}>
        <View style={s.conciergeBtnRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('영수증 촬영 및 업로드')}
            style={({ pressed }) => [
              s.conciergePrimaryBtn,
              pressed && { opacity: 0.88 },
            ]}
            onPress={onOpenExpenses}
          >
            <Ionicons
              name="receipt-outline"
              size={15}
              color={colors.actionForeground}
              accessible={false}
            />
            <Text style={s.conciergePrimaryBtnText} accessible={false}>
              {t('영수증으로 기록하기')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('일정 보기')}
            style={({ pressed }) => [
              s.conciergeSecondaryBtn,
              pressed && { opacity: 0.88 },
            ]}
            onPress={onOpen}
          >
            <Text style={s.conciergeSecondaryBtnText} accessible={false}>
              {t('내 일정 전체보기')}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={15}
              color={homePalette.coralDeep}
              accessible={false}
            />
          </Pressable>
        </View>

        {receipts.length > 0 && (
          <View style={{ gap: 8, paddingTop: 8 }}>
            <View style={s.subHeaderRow}>
              <Text style={s.subHeaderTitle}>
                {t('저장한 영수증')} ({receipts.length})
              </Text>
            </View>
            {receipts.slice(0, 2).map((receipt) => {
              // 최근 등록한 영수증 상호명과 금액을 요약해 보여준다.
              return (
                <View key={receipt.id} style={s.receiptFeedCard}>
                  <View style={s.receiptFeedLeft}>
                    <View style={s.receiptFeedIcon} accessible={false}>
                      <Text style={{ fontSize: 16 }} accessible={false}>
                        🧾
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.receiptMerchant} numberOfLines={1}>
                        {receipt.merchant}
                      </Text>
                      <Text style={s.meta}>{receipt.date}</Text>
                    </View>
                  </View>
                  <Text style={s.receiptAmount}>
                    {receipt.currency}{' '}
                    {new Intl.NumberFormat(getLocale(), {
                      maximumFractionDigits: 2,
                    }).format(Number(receipt.amount))}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

// 개인 사진은 기존 권한 검사와 서명 주소를 사용하고 실패하면 중립 바탕을 남긴다.
function HomeTravelPhoto({
  userId,
  tripId,
  mediaId,
}: {
  userId: string;
  tripId: string;
  mediaId: string;
}) {
  // 서명된 비공개 이미지 주소를 조회하고 로드 실패 시 폴백을 유지한다.
  const query = usePrivatePhotoQuery(userId, tripId, mediaId);
  const [failed, setFailed] = useState('');
  return query.data && !query.isError && failed !== query.data ? (
    <Image
      accessible={false}
      source={{ uri: query.data }}
      style={StyleSheet.absoluteFill}
      resizeMode="cover"
      onError={() => {
        // 이미지 로드 실패 시 실패한 URL을 기록해 깨진 아이콘을 숨긴다.
        setFailed(query.data || '');
      }}
    />
  ) : null;
}
