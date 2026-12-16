import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppText from '@/components/ui/AppText';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getPublicCommunityPost } from '@wherego/api-client';
import { getLegalDocument } from '@wherego/domain';
import { useLocale } from '@/features/localization/localeState';
import { apiBaseUrl } from '@/features/workspace/shared/manager/service';
import { tp } from '@/features/localization/plannerCopy';
import {
  colorToken,
  numberToken,
  transitRadius,
  transitSpace,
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

const policyActionCopy = {
  ko: {
    expandAll: '전체 펼치기',
    collapseAll: '전체 접기',
    articlesHeading: '조문별 전문',
    openWeb: '웹 브라우저에서 공개 문서 열기',
  },
  en: {
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    articlesHeading: 'Full articles',
    openWeb: 'Open public web page in browser',
  },
  ja: {
    expandAll: 'すべて開く',
    collapseAll: 'すべて閉じる',
    articlesHeading: '条文全文',
    openWeb: 'ブラウザで公開ページを開く',
  },
} as const;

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

// 앱 안에 이용약관·개인정보 처리방침 요약과 전문을 내장해 오프라인에서도 즉시 열람한다.
export function PolicyScreen() {
  const params = useLocalSearchParams<{ document?: string }>();
  const requestedKind = params.document === 'privacy' ? 'privacy' : 'terms';
  return <PolicyPanel key={requestedKind} initialKind={requestedKind} />;
}

function PolicyPanel({ initialKind }: { initialKind: 'terms' | 'privacy' }) {
  const locale = useLocale();
  const { color, mode } = useTransitTheme();
  const [activeKind, setActiveKind] = useState<'terms' | 'privacy'>(
    initialKind,
  );
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [externalFailed, setExternalFailed] = useState(false);

  const doc = getLegalDocument(activeKind, locale);
  const actions = policyActionCopy[locale];
  const externalUrl =
    activeKind === 'terms'
      ? process.env.EXPO_PUBLIC_TERMS_URL
      : process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
  const validExternalUrl =
    typeof externalUrl === 'string' && /^https:\/\//.test(externalUrl)
      ? externalUrl
      : undefined;

  const isArticleOpen = (id: string, index: number) =>
    id in openIds ? Boolean(openIds[id]) : index === 0;
  const allOpen = doc.articles.every((article, index) =>
    isArticleOpen(article.id, index),
  );

  function selectTab(next: 'terms' | 'privacy') {
    setActiveKind(next);
    setOpenIds({});
    setExternalFailed(false);
  }

  function toggleArticle(id: string, index: number) {
    const current = isArticleOpen(id, index);
    setOpenIds((previous) => ({ ...previous, [id]: !current }));
  }

  function toggleAllArticles() {
    const nextState = !allOpen;
    const updated: Record<string, boolean> = {};
    for (const article of doc.articles) {
      updated[article.id] = nextState;
    }
    setOpenIds(updated);
  }

  return (
    <PlannerScreen title={tp('policy')} testID="planner-policy">
      <View accessibilityRole="tablist" style={policyStyles.tabRow}>
        {(['terms', 'privacy'] as const).map((kind) => {
          const selected = activeKind === kind;
          return (
            <Pressable
              key={kind}
              testID={`policy-tab-${kind}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              aria-selected={selected}
              onPress={() => selectTab(kind)}
              style={[
                policyStyles.policyTab,
                {
                  backgroundColor: selected ? color.selected : color.muted,
                  borderColor: selected ? color.onSelected : color.border,
                  borderWidth: selected
                    ? numberToken('primitive.border.selected')
                    : numberToken('primitive.border.hairline'),
                },
              ]}
            >
              <AppText
                style={{
                  color: selected ? color.onSelected : color.secondary,
                  fontSize: transitType.labelSmall.fontSize,
                  lineHeight: transitType.labelSmall.lineHeight,
                  fontWeight: '700',
                  textAlign: 'center',
                }}
              >
                {tp(kind)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={policyStyles.metaRow}>
        <PlannerText role="caption" muted>
          {`${doc.effectiveLabel} · v${doc.version}`}
        </PlannerText>
        <View
          style={[
            policyStyles.statusBadge,
            {
              backgroundColor: colorToken(
                `semantic.${mode}.color.status.success.surface`,
              ),
            },
          ]}
        >
          <AppText
            style={{
              color: colorToken(
                `semantic.${mode}.color.status.success.foreground`,
              ),
              fontSize: transitType.caption.fontSize,
              lineHeight: transitType.caption.lineHeight,
              fontWeight: '700',
            }}
          >
            {doc.offlineBadge}
          </AppText>
        </View>
      </View>

      <PlannerCard>
        <PlannerText role="item">{doc.summaryTitle}</PlannerText>
        {doc.summaryBullets.map((bullet, index) => (
          <View
            key={`${doc.kind}-summary-${index}`}
            style={policyStyles.bullet}
          >
            <PlannerText role="bodyStrong">•</PlannerText>
            <View style={policyStyles.bulletCopy}>
              <PlannerText role="support">{bullet}</PlannerText>
            </View>
          </View>
        ))}
      </PlannerCard>

      <View style={policyStyles.sectionHeader}>
        <PlannerText role="item">
          {`${actions.articlesHeading} (${doc.articles.length})`}
        </PlannerText>
        <Pressable
          accessibilityRole="button"
          onPress={toggleAllArticles}
          style={policyStyles.expandButton}
        >
          <AppText
            style={{
              color: color.onSelected,
              fontSize: transitType.labelSmall.fontSize,
              lineHeight: transitType.labelSmall.lineHeight,
              fontWeight: '700',
            }}
          >
            {allOpen ? actions.collapseAll : actions.expandAll}
          </AppText>
        </Pressable>
      </View>

      {doc.articles.map((article, index) => {
        const expanded = isArticleOpen(article.id, index);
        return (
          <View
            key={article.id}
            style={[
              policyStyles.articleCard,
              { backgroundColor: color.surface, borderColor: color.border },
            ]}
          >
            <Pressable
              testID={`policy-article-${article.id}`}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              aria-expanded={expanded}
              onPress={() => toggleArticle(article.id, index)}
              style={policyStyles.articleHeader}
            >
              <View style={policyStyles.bulletCopy}>
                <PlannerText role="bodyStrong">{article.title}</PlannerText>
              </View>
              <Ionicons
                accessible={false}
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={numberToken('primitive.dimension.icon')}
                color={color.secondary}
              />
            </Pressable>
            {expanded ? (
              <View
                style={[
                  policyStyles.articleBody,
                  { borderTopColor: color.border },
                ]}
              >
                <PlannerText role="support" muted>
                  {article.body}
                </PlannerText>
              </View>
            ) : null}
          </View>
        );
      })}

      {validExternalUrl ? (
        <PlannerButton
          label={actions.openWeb}
          quiet
          icon="open-outline"
          onPress={() => {
            setExternalFailed(false);
            void Linking.openURL(validExternalUrl).catch(() =>
              setExternalFailed(true),
            );
          }}
        />
      ) : null}

      {externalFailed ? (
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

const policyStyles = StyleSheet.create({
  tabRow: {
    flexDirection: 'row',
    gap: transitSpace[2],
  },
  policyTab: {
    flex: 1,
    minHeight: numberToken('primitive.dimension.touch'),
    borderRadius: transitRadius.control,
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[2],
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: transitSpace[2],
  },
  statusBadge: {
    paddingHorizontal: transitSpace[2],
    paddingVertical: transitSpace[2],
    borderRadius: transitRadius.small,
  },
  bullet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
  },
  bulletCopy: {
    flex: 1,
    minWidth: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: transitSpace[2],
  },
  expandButton: {
    minHeight: numberToken('primitive.dimension.touch'),
    minWidth: numberToken('primitive.dimension.touch'),
    paddingHorizontal: transitSpace[2],
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  articleCard: {
    borderWidth: numberToken('primitive.border.hairline'),
    borderRadius: transitRadius.card,
    overflow: 'hidden',
  },
  articleHeader: {
    minHeight: numberToken('primitive.dimension.touch'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: transitSpace[2],
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[2],
  },
  articleBody: {
    borderTopWidth: numberToken('primitive.border.hairline'),
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[2],
  },
});

const sharedStyles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: numberToken('primitive.space.2'),
    paddingHorizontal: numberToken('primitive.space.2'),
    paddingVertical: numberToken('primitive.space.2'),
    borderRadius: transitRadius.small,
  },
  heading: { gap: numberToken('primitive.space.2') },
  day: { gap: numberToken('primitive.space.4') },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: numberToken('primitive.space.2'),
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
  placeCopy: { flex: 1, minWidth: 0, gap: numberToken('primitive.space.2') },
});
