import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTripStore } from '@/stores/useTripStore';
import { useLocale } from '@/features/localization/localeState';
import { tp, type PlannerCopyKey } from '@/features/localization/plannerCopy';
import {
  numberToken,
  transitRadius,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  PlannerButton,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from '@/features/travel-planner/ui/PlannerUi';
import { authReturn } from '../model/authReturn';
import { completedDestination } from '../model/destination';
import {
  hasServiceConsent,
  saveServiceConsent,
  serviceConsentItems,
  type ServiceConsentItem,
} from '../model/serviceConsent';
import OnboardingProgress from './OnboardingProgress';

const itemCopy: Record<ServiceConsentItem, PlannerCopyKey> = {
  terms: 'consentTerms',
  privacy: 'consentPrivacy',
};

// 로그인 다음 단계. 필수 약관에 모두 동의해야 프로필 만들기·홈으로 넘어간다.
export default function ConsentScreen() {
  useLocale();
  const { color } = useTransitTheme();
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const user = useTripStore((state) => state.currentUser);
  const [accepted, setAccepted] = useState<ServiceConsentItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const all = serviceConsentItems.every((item) => accepted.includes(item));

  function toggle(item: ServiceConsentItem) {
    setAccepted((current) =>
      current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item],
    );
  }

  async function submit() {
    if (!user || !all || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await saveServiceConsent(user.id, accepted);
      await continueOnboarding();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  // 로그인 전에 요청한 복귀 정보를 그대로 넘겨 프로필 만들기 또는 원래 화면으로 간다.
  async function continueOnboarding() {
    const entry = authReturn(
      params.next,
      params.destination,
      params.tripId,
      params,
    );
    router.replace(
      await completedDestination(
        entry.next,
        entry.destination,
        entry.tripId,
        false,
        entry,
      ),
    );
  }

  // 이미 현재 버전에 동의한 계정이 주소로 다시 들어오면 다음 단계로 넘긴다.
  useEffect(() => {
    if (!user) return;
    let active = true;
    void hasServiceConsent(user.id).then((consented) => {
      if (active && consented) void continueOnboarding();
    });
    return () => {
      active = false;
    };
    // 계정이 바뀔 때만 다시 확인한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  return (
    <PlannerScreen
      title={tp('consentHeader')}
      testID="onboarding-consent"
      onBack={() => router.replace('/login')}
      footer={
        <PlannerButton
          copy="consentContinue"
          primary
          disabled={!all || busy || !user}
          loading={busy}
          onPress={() => void submit()}
        />
      }
    >
      <OnboardingProgress step={1} total={2} />
      <PlannerText role="display">{tp('consentTitle')}</PlannerText>
      <PlannerText muted>{tp('consentSub')}</PlannerText>
      <View style={[s.group, { borderColor: color.border }]}>
        <ConsentRow
          label={tp('consentAll')}
          checked={all}
          strong
          onToggle={() => setAccepted(all ? [] : [...serviceConsentItems])}
        />
        <View style={[s.divider, { backgroundColor: color.border }]} />
        {serviceConsentItems.map((item) => (
          <ConsentRow
            key={item}
            label={tp(itemCopy[item])}
            checked={accepted.includes(item)}
            onToggle={() => toggle(item)}
            onView={() =>
              router.push({
                pathname: '/planner/policy',
                params: { document: item },
              })
            }
          />
        ))}
      </View>
      {failed ? <PlannerNotice copy="consentSaveFailed" warning /> : null}
    </PlannerScreen>
  );
}

// 체크 표시와 항목 이름을 한 줄 터치 영역으로 묶고, 문서 보기는 오른쪽 버튼으로 둔다.
function ConsentRow({
  label,
  checked,
  strong = false,
  onToggle,
  onView,
}: {
  label: string;
  checked: boolean;
  strong?: boolean;
  onToggle: () => void;
  onView?: () => void;
}) {
  const { color } = useTransitTheme();
  const icon = numberToken('primitive.dimension.iconLarge');
  return (
    <View style={s.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        onPress={onToggle}
        style={s.check}
      >
        <Ionicons
          accessible={false}
          name={checked ? 'checkmark-circle' : 'ellipse-outline'}
          size={icon}
          color={checked ? color.primary : color.control}
        />
        <View style={s.label}>
          <PlannerText role={strong ? 'bodyStrong' : 'body'}>
            {label}
          </PlannerText>
        </View>
      </Pressable>
      {onView ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${label} ${tp('consentView')}`}
          onPress={onView}
          style={s.view}
        >
          <PlannerText role="support" muted>
            {tp('consentView')}
          </PlannerText>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  group: {
    borderWidth: numberToken('primitive.border.hairline'),
    borderRadius: transitRadius.card,
    paddingHorizontal: transitSpace[4],
    paddingVertical: transitSpace[2],
  },
  divider: {
    height: numberToken('primitive.border.hairline'),
    marginVertical: transitSpace[2],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: transitSpace[2] },
  check: {
    flex: 1,
    minHeight: numberToken('primitive.dimension.touch'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[2],
  },
  label: { flex: 1, minWidth: 0 },
  view: {
    minHeight: numberToken('primitive.dimension.touch'),
    minWidth: numberToken('primitive.dimension.touch'),
    alignItems: 'center',
    justifyContent: 'center',
  },
});
