import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from '@/components/ui/AppText';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getPublicCommunityPost } from '@wherego/api-client';
import { useLocale } from '@/features/localization/localeState';
import { apiBaseUrl } from '@/features/workspace/shared/manager/service';
import { tp } from '@/features/localization/plannerCopy';
import {
  colorToken,
  numberToken,
  transitRadius,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  PlannerButton,
  PlannerCard,
  PlannerEmpty,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';

export function HelpScreen() {
  useLocale();
  const [failed, setFailed] = useState(false);
  const url = process.env.EXPO_PUBLIC_SUPPORT_URL;
  return (
    <PlannerScreen title={tp('help')} testID="planner-help">
      <PlannerText>{tp('helpCopy')}</PlannerText>
      <PlannerCard>
        <PlannerText role="section">{tp('helpOffline')}</PlannerText>
        <PlannerText>{tp('guestNote')}</PlannerText>
      </PlannerCard>
      <PlannerCard>
        <PlannerText role="section">{tp('helpStorage')}</PlannerText>
        <PlannerText>{tp('localSaveRecovery')}</PlannerText>
        <PlannerText>{tp('cloudSaveRecovery')}</PlannerText>
      </PlannerCard>
      <PlannerCard>
        <PlannerText role="section">{tp('helpLogin')}</PlannerText>
        <PlannerText>{tp('importNote')}</PlannerText>
      </PlannerCard>
      {failed || !url ? <PlannerNotice copy="noHelpContact" /> : null}
      <PlannerButton
        copy="contact"
        disabled={!url || !/^https:\/\//.test(url)}
        onPress={() => {
          if (url) void Linking.openURL(url).catch(() => setFailed(true));
        }}
      />
    </PlannerScreen>
  );
}

export function PolicyScreen() {
  useLocale();
  const params = useLocalSearchParams<{ document?: string }>();
  const [failed, setFailed] = useState(false);
  const open = (kind: 'terms' | 'privacy') => {
    const url =
      kind === 'terms'
        ? process.env.EXPO_PUBLIC_TERMS_URL
        : process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
    if (!url || !/^https:\/\//.test(url)) {
      setFailed(true);
      return;
    }
    void Linking.openURL(url).catch(() => setFailed(true));
  };
  return (
    <PlannerScreen title={tp('policy')} testID="planner-policy">
      <PlannerText>{tp('legalRetry')}</PlannerText>
      <PlannerButton
        copy="terms"
        primary={params.document === 'terms'}
        onPress={() => open('terms')}
      />
      <PlannerButton
        copy="privacy"
        primary={params.document === 'privacy'}
        onPress={() => open('privacy')}
      />
      {failed ||
      !process.env.EXPO_PUBLIC_TERMS_URL ||
      !process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ? (
        <PlannerNotice copy="legalUnavailable" warning />
      ) : null}
    </PlannerScreen>
  );
}

// 공유 받은 일정을 읽기만 할 수 있게 DAY별 장소 목록으로 보여 준다.
export function SharedTripScreen() {
  useLocale();
  const { color } = useTransitTheme();
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const router = useRouter();
  const query = useQuery({
    queryKey: ['planner-shared-trip', postId],
    queryFn: ({ signal }) =>
      getPublicCommunityPost(apiBaseUrl(), postId, signal),
    retry: false,
  });
  const post = query.data;
  const days =
    post?.snapshot.days?.map((day) => ({
      number: day.dayNumber,
      date: day.date,
    })) ||
    [...new Set(post?.snapshot.itinerary.map((item) => item.date) || [])].map(
      (date, index) => ({ number: index + 1, date }),
    );
  return (
    <PlannerScreen
      title={tp('share')}
      testID="planner-shared"
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/welcome')
      }
    >
      <View
        style={[sharedStyles.badge, { backgroundColor: color.selected }]}
        accessibilityRole="text"
      >
        <Ionicons
          accessible={false}
          name="eye-outline"
          size={16}
          color={color.onSelected}
        />
        <PlannerText role="labelSmall">{tp('readOnly')}</PlannerText>
      </View>
      {query.isLoading ? (
        <PlannerLoading />
      ) : query.error || !post ? (
        <PlannerEmpty
          copy="deletedShare"
          icon="link-outline"
          action={
            query.error ? (
              <PlannerButton
                copy="retry"
                onPress={() => void query.refetch()}
              />
            ) : undefined
          }
        />
      ) : (
        <>
          <View style={sharedStyles.heading}>
            <PlannerText role="title">{post.title}</PlannerText>
            <PlannerText muted>{tp('shareCopy')}</PlannerText>
          </View>
          {days.map((day) => {
            const places = post.snapshot.itinerary
              .filter((item) =>
                item.dayNumber
                  ? item.dayNumber === day.number
                  : item.date === day.date,
              )
              .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
            return (
              <View key={day.number} style={sharedStyles.day}>
                <PlannerText role="section">
                  {tp('dayLabel', day.number)}
                </PlannerText>
                {places.length ? (
                  places.map((place, index) => (
                    <SharedPlaceRow
                      key={place.id || `${day.number}:${index}`}
                      order={index + 1}
                      title={place.title}
                      address={place.address}
                    />
                  ))
                ) : (
                  <PlannerText role="support" muted>
                    {tp('emptyDay')}
                  </PlannerText>
                )}
              </View>
            );
          })}
        </>
      )}
    </PlannerScreen>
  );
}

// 방문 순서 번호와 장소명·주소를 한 행으로 보여 준다.
// 공개 사본에는 머무는 시간이 없어 시안의 체류 줄은 표시하지 않는다.
function SharedPlaceRow({
  order,
  title,
  address,
}: {
  order: number;
  title: string;
  address?: string | null;
}) {
  const { color, mode } = useTransitTheme();
  return (
    <View
      style={[
        sharedStyles.place,
        { backgroundColor: color.surface, borderColor: color.border },
      ]}
    >
      <View
        accessible={false}
        style={[
          sharedStyles.order,
          {
            backgroundColor: colorToken(`semantic.${mode}.color.route.marker`),
          },
        ]}
      >
        <PlannerOrderText mode={mode}>{order}</PlannerOrderText>
      </View>
      <View style={sharedStyles.placeCopy}>
        <PlannerText role="item">{title}</PlannerText>
        <PlannerText role="support" muted>
          {address || tp('noAddress')}
        </PlannerText>
      </View>
    </View>
  );
}

// 순서 원 안의 번호는 표식 위 글자색을 쓴다.
function PlannerOrderText({
  children,
  mode,
}: {
  children: number;
  mode: 'light' | 'dark';
}) {
  return (
    <AppText
      style={{
        color: colorToken(`semantic.${mode}.color.route.onMarker`),
        fontSize: transitType.labelSmall.fontSize,
        lineHeight: transitType.labelSmall.lineHeight,
        fontWeight: '700',
      }}
    >
      {children}
    </AppText>
  );
}

const sharedStyles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: numberToken('primitive.space.2'),
    paddingHorizontal: numberToken('primitive.space.3'),
    paddingVertical: numberToken('primitive.space.2'),
    borderRadius: transitRadius.small,
  },
  heading: { gap: numberToken('primitive.space.2') },
  day: { gap: numberToken('primitive.space.4') },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: numberToken('primitive.space.3'),
    padding: numberToken('primitive.space.4'),
    borderWidth: 1,
    borderRadius: transitRadius.card,
  },
  order: {
    width: numberToken('primitive.dimension.marker'),
    height: numberToken('primitive.dimension.marker'),
    borderRadius: transitRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeCopy: { flex: 1, minWidth: 0, gap: numberToken('primitive.space.1') },
});
