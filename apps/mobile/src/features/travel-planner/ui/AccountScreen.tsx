import { getLocale, useLocale } from '@/features/localization/localeState';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import type { PersistedTrip } from '@wherego/domain';
import { calendarDateSchema } from '@wherego/validation';
import AppText from '@/components/ui/AppText';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { tripListQueryOptions } from '@/features/workspace/shared/manager/tripQueries';
import { useMemberPhoto } from '@/features/profile/ui/useMemberPhoto';
import { SettingGroup, SettingRow } from './SettingRows';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTripStore } from '@/stores/useTripStore';
import { getCloudSession } from '@/services/cloudAuth';
import {
  importGuestTrip,
  localGuestTrips,
} from '@/services/guestImportService';
import { readPlanner } from '../manager/plannerRepository';
import { tp } from '@/features/localization/plannerCopy';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DesignButton from '@/components/ui/DesignButton';
import { useAccountRetirement } from '@/features/profile/manager/useAccountRetirement';
import { t } from '@/features/localization/translate';
import { LanguageChoice } from './EntryScreens';
import {
  PlannerButton,
  PlannerCard,
  PlannerEmpty,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from './PlannerUi';

const subscribeHydration = () => () => undefined;
const clientHydrated = () => true;
const serverHydrated = () => false;

export function AccountScreen() {
  const user = useTripStore((state) => state.currentUser);
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydrated,
    serverHydrated,
  );
  // 웹 정적 HTML에는 로그인 정보·아이콘 글꼴이 없다. 첫 렌더는 HTML과 같게 두고 본문은 그 뒤에 그린다.
  if (Platform.OS === 'web' && !hydrated)
    return (
      <PlannerScreen title={tp('mine')} root testID="planner-account">
        <PlannerLoading />
      </PlannerScreen>
    );
  return <AccountPanel key={user?.id || 'none'} />;
}
const languageNames = { ko: '한국어', en: 'English', ja: '日本語' } as const;

// 기기 날짜를 YYYY-MM-DD로 바꾼다. 여행 날짜는 달력 날짜로 저장돼 시간대 변환을 하지 않는다.
function localToday(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

// 저장한 여행 수와 끝난 여행 수를 센다. 날짜를 정하지 않은 여행은 끝난 여행에 넣지 않는다.
export function tripCounts(
  trips: readonly PersistedTrip[],
  today: string,
): { saved: number; past: number } {
  return {
    saved: trips.length,
    past: trips.filter(
      (trip) =>
        trip.dateMode !== 'undated' &&
        calendarDateSchema.safeParse(trip.endDate).success &&
        trip.endDate < today,
    ).length,
  };
}

// 마이 맨 위: 사진(회원만)·닉네임·로그인 방법, 그 아래 실제 여행 수.
function ProfileSummary() {
  const { color } = useTransitTheme();
  const router = useRouter();
  const user = useTripStore((state) => state.currentUser);
  const guest = user?.authProvider === 'guest';
  const photo = useMemberPhoto(
    guest ? undefined : user?.id,
    user?.avatarUrl ?? undefined,
  );
  const trips = useQuery({
    ...tripListQueryOptions(user?.id || ''),
    enabled: Boolean(user),
    networkMode: 'always',
  });
  const counts = trips.data ? tripCounts(trips.data, localToday()) : null;
  const nickname =
    user?.nicknameConfigured === false ? '' : user?.nickname?.trim() || '';
  return (
    <View testID="my-profile" style={s.profile}>
      <Pressable
        testID="my-profile-edit"
        accessibilityRole="button"
        accessibilityLabel={`${nickname || tp('nicknameFallback')}, ${tp('profileEditOpen')}`}
        onPress={() => router.push('/profile-edit')}
        style={({ pressed }) => [s.profileHeading, pressed && { opacity: 0.7 }]}
      >
        <View
          accessible={false}
          style={[s.avatar, { backgroundColor: color.selected }]}
        >
          <Image
            source={
              photo ??
              require('../../../../assets/brand/tripprint-v1/tripprint-app-icon-source.png')
            }
            resizeMode={photo ? 'cover' : 'contain'}
            style={photo ? s.avatarPhoto : s.avatarDefault}
          />
        </View>
        <View style={s.profileCopy}>
          <PlannerText role="title">
            {nickname || tp('nicknameFallback')}
          </PlannerText>
          <PlannerText role="support" muted>
            {guest
              ? tp('providerGuest')
              : t(accountProviderLabels[user?.authProvider ?? 'email'])}
          </PlannerText>
        </View>
        <Ionicons
          accessible={false}
          name="chevron-forward"
          size={numberToken('primitive.dimension.icon')}
          color={color.secondary}
        />
      </Pressable>
      {counts ? (
        <View style={[s.stats, { backgroundColor: color.muted }]}>
          <TripStat label={tp('savedTripsCount')} value={counts.saved} />
          <View
            accessible={false}
            style={[s.statDivider, { backgroundColor: color.border }]}
          />
          <TripStat label={tp('pastTripsCount')} value={counts.past} />
        </View>
      ) : null}
    </View>
  );
}

// 숫자를 이름보다 크게 보여 준다(값 강조).
function TripStat({ label, value }: { label: string; value: number }) {
  const { color } = useTransitTheme();
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} style={s.stat}>
      <AppText style={[s.statValue, { color: color.text }]}>
        {new Intl.NumberFormat(getLocale()).format(value)}
      </AppText>
      <PlannerText role="support" muted>
        {label}
      </PlannerText>
    </View>
  );
}

function AccountPanel() {
  const locale = useLocale();
  const { color } = useTransitTheme();
  const user = useTripStore((state) => state.currentUser);
  const guest = user?.authProvider === 'guest';
  const router = useRouter();
  const [language, setLanguage] = useState(false);
  const [logout, setLogout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await useTripStore.getState().logout();
      router.replace('/login');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PlannerScreen title={tp('mine')} root testID="planner-account">
      {user ? <ProfileSummary /> : <PlannerLoading />}
      {guest ? (
        <View
          testID="my-guest-storage"
          style={[s.storage, { backgroundColor: color.selected }]}
        >
          <AppText style={[s.storageText, { color: color.onSelected }]}>
            {tp('guestNote')}
          </AppText>
          <PlannerButton
            copy="login"
            primary
            onPress={() => router.push('/login')}
          />
        </View>
      ) : null}
      <SettingGroup title={tp('settingsSection')}>
        <SettingRow
          testID="my-language"
          icon="language-outline"
          label={tp('language')}
          value={languageNames[locale]}
          onPress={() => setLanguage(true)}
        />
        {user && !guest ? (
          <SettingRow
            icon="phone-portrait-outline"
            label={tp('import')}
            onPress={() => router.push('/local-records')}
          />
        ) : null}
        <SettingRow
          icon="help-circle-outline"
          label={tp('help')}
          onPress={() => router.push('/planner/help')}
        />
        <SettingRow
          icon="document-text-outline"
          label={tp('policy')}
          onPress={() => router.push('/planner/policy')}
        />
        <SettingRow
          icon="information-circle-outline"
          label={tp('appVersion')}
          value={Constants.expoConfig?.version || '-'}
          last
        />
      </SettingGroup>
      {user && !guest ? (
        <SettingGroup title={tp('accountSection')}>
          <SettingRow
            icon="log-out-outline"
            label={tp('logout')}
            onPress={() => setLogout(true)}
          />
          <SettingRow
            icon="trash-outline"
            label={tp('deleteAccount')}
            danger
            last
            onPress={() => router.push('/account')}
          />
        </SettingGroup>
      ) : null}
      <ActionSheet
        visible={language}
        title={tp('language')}
        onClose={() => setLanguage(false)}
      >
        <LanguageChoice />
      </ActionSheet>
      <ConfirmDialog
        visible={logout}
        title={tp('logoutTitle')}
        description={tp('logoutCopy')}
        onClose={() => setLogout(false)}
        busy={busy}
        actions={[
          { label: tp('cancel'), onPress: () => setLogout(false) },
          { label: tp('logout'), loading: busy, onPress: () => void signOut() },
        ]}
      >
        {failed ? <PlannerNotice copy="accountFailed" warning /> : null}
      </ConfirmDialog>
    </PlannerScreen>
  );
}

export function GuestImportScreen() {
  const user = useTripStore((state) => state.currentUser);
  return <GuestImportPanel key={user?.id || 'none'} />;
}
function GuestImportPanel() {
  useLocale();
  const user = useTripStore((state) => state.currentUser);
  const member = Boolean(user && user.authProvider !== 'guest');
  const router = useRouter();
  const cache = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, 'success' | 'failed'>>(
    {},
  );
  const lock = useRef(false);
  const local = useQuery({
    queryKey: ['planner-local-import', user?.id],
    queryFn: localGuestTrips,
    enabled: member,
    retry: false,
    networkMode: 'always',
  });
  const account = useQuery({
    queryKey: ['planner-import-account', user?.id],
    enabled: member,
    queryFn: getCloudSession,
    retry: false,
  });
  const confirmed = account.data?.user.id === user?.id;
  async function importSelected() {
    if (!user || !local.data || !confirmed || lock.current) return;
    const owner = user.id;
    const source = local.data;
    lock.current = true;
    setBusy(true);
    try {
      for (const trip of source.document.trips.filter((item) =>
        selected.includes(item.trip.id),
      )) {
        if (useTripStore.getState().currentUser?.id !== owner) return;
        try {
          const id = await importGuestTrip(owner, source.document, trip);
          const saved = await readPlanner(owner, id);
          if (saved.trip.id !== id || saved.trip.ownerId !== owner)
            throw new Error('IMPORT_UNCONFIRMED');
          setResults((previous) => ({
            ...previous,
            [trip.trip.id]: 'success',
          }));
        } catch {
          if (useTripStore.getState().currentUser?.id === owner)
            setResults((previous) => ({
              ...previous,
              [trip.trip.id]: 'failed',
            }));
        }
      }
      void cache.invalidateQueries({ queryKey: ['wherego', owner] });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <PlannerScreen
      title={tp('import')}
      testID="planner-import"
      footer={
        <PlannerButton
          copy="importSelected"
          primary
          loading={busy}
          disabled={!confirmed || !selected.length}
          onPress={() => void importSelected()}
        />
      }
    >
      <PlannerText>{tp('localImportCopy')}</PlannerText>
      {!member ? (
        <>
          <PlannerNotice copy="serverHelp" />
          <PlannerButton copy="login" onPress={() => router.push('/login')} />
        </>
      ) : account.isLoading || local.isLoading ? (
        <PlannerLoading />
      ) : (
        <>
          {confirmed ? (
            <PlannerCard>
              <PlannerText role="labelSmall">{tp('targetAccount')}</PlannerText>
              <PlannerText>{account.data?.user.email}</PlannerText>
            </PlannerCard>
          ) : (
            <PlannerNotice copy="accountFailed" warning />
          )}
          {local.error ? (
            <>
              <PlannerNotice copy="loadFailed" warning />
              <PlannerButton
                copy="retry"
                onPress={() => void local.refetch()}
              />
            </>
          ) : !local.data?.document.trips.length ? (
            <PlannerEmpty copy="emptyImport" />
          ) : (
            local.data.document.trips.map((trip) => (
              <PlannerCard key={trip.trip.id}>
                <DesignButton
                  label={trip.trip.title}
                  checked={selected.includes(trip.trip.id)}
                  disabled={busy || results[trip.trip.id] === 'success'}
                  onPress={() =>
                    setSelected((previous) =>
                      previous.includes(trip.trip.id)
                        ? previous.filter((id) => id !== trip.trip.id)
                        : [...previous, trip.trip.id],
                    )
                  }
                />
                {results[trip.trip.id] ? (
                  <PlannerNotice
                    copy={
                      results[trip.trip.id] === 'success'
                        ? 'importComplete'
                        : 'importFailed'
                    }
                    warning={results[trip.trip.id] === 'failed'}
                  />
                ) : null}
              </PlannerCard>
            ))
          )}
        </>
      )}
    </PlannerScreen>
  );
}

export function AccountDeletionScreen() {
  useLocale();
  const controller = useAccountRetirement();
  const { management, user, confirming } = controller;
  return (
    <PlannerScreen title={tp('deleteAccount')} testID="planner-delete-account">
      {controller.completed ? (
        <>
          <PlannerNotice copy="deletePending" />
          <PlannerButton
            copy="login"
            onPress={() => controller.router.replace('/login')}
          />
        </>
      ) : !user || user.authProvider === 'guest' ? (
        <PlannerNotice copy="serverHelp" />
      ) : controller.loading ? (
        <PlannerLoading />
      ) : (
        <>
          {management ? (
            <PlannerCard>
              <PlannerText role="labelSmall">{tp('targetAccount')}</PlannerText>
              <PlannerText>
                {management.account.email || tp('cloudStorage')}
              </PlannerText>
              <PlannerText>
                {t('삭제할 내 여행 {count}개', {
                  count: management.preview.ownedTripsToDelete.length,
                })}
              </PlannerText>
            </PlannerCard>
          ) : null}
          {controller.error ? (
            <PlannerNotice warning>{controller.error}</PlannerNotice>
          ) : null}
          {controller.notice ? (
            <PlannerNotice>{controller.notice}</PlannerNotice>
          ) : null}
          {management?.transfers.map((trip) => (
            <PlannerCard key={trip.id}>
              <PlannerText role="item">{trip.title}</PlannerText>
              <PlannerText>
                {t('함께한 여행의 소유권을 먼저 이전해 주세요.')}
              </PlannerText>
              {trip.candidates.map((candidate) => (
                <DesignButton
                  key={candidate.id}
                  label={candidate.name}
                  selected={controller.selection[trip.id] === candidate.id}
                  onPress={() => controller.chooseOwner(trip.id, candidate.id)}
                />
              ))}
              <PlannerButton
                label={t('소유권 이전하기')}
                onPress={() => controller.confirmTransfer(trip.id)}
              />
            </PlannerCard>
          ))}
          <PlannerButton
            copy="reload"
            onPress={controller.reload}
            disabled={controller.busy}
          />
          {controller.reauthenticate ? (
            <PlannerButton
              copy="login"
              onPress={controller.requestReauthentication}
            />
          ) : (
            <PlannerButton
              copy="deleteAccount"
              danger
              disabled={
                !management ||
                controller.busy ||
                Boolean(management.preview.ownershipTransfersRequired.length)
              }
              onPress={controller.confirmDeletion}
            />
          )}
        </>
      )}
      <ConfirmDialog
        visible={Boolean(confirming)}
        title={
          confirming?.kind === 'transfer'
            ? t('소유권을 이전할까요?')
            : tp('deleteAccount')
        }
        description={
          confirming?.kind === 'transfer'
            ? `${confirming.tripTitle} → ${confirming.name}`
            : tp('deleteNotice')
        }
        busy={controller.busy}
        onClose={controller.cancelConfirmation}
        actions={[
          { label: tp('cancel'), onPress: controller.cancelConfirmation },
          {
            label: tp('check'),
            variant: 'destructive',
            loading: controller.busy,
            onPress: controller.confirmRequest,
          },
        ]}
      />
    </PlannerScreen>
  );
}

const avatarSize = transitSpace[16];
const accountProviderLabels = {
  google: 'Google 계정',
  kakao: '카카오 계정',
  naver: '네이버 계정',
  facebook: 'Facebook 계정',
  apple: 'Apple 계정',
  email: '이메일 계정',
  guest: '게스트 계정',
} as const;
const s = StyleSheet.create({
  profile: { gap: transitSpace[4] },
  profileHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: transitSpace[4],
  },
  avatar: {
    width: avatarSize,
    height: avatarSize,
    borderRadius: transitRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarPhoto: { width: '100%', height: '100%' },
  avatarDefault: { width: '72%', aspectRatio: 337 / 216 },
  profileCopy: { flex: 1, minWidth: 0, gap: transitSpace[1] },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: transitRadius.card,
    paddingVertical: transitSpace[4],
  },
  stat: { flex: 1, alignItems: 'center', gap: transitSpace[1] },
  statValue: {
    fontSize: transitType.section.fontSize,
    lineHeight: transitType.section.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statDivider: { width: 1, alignSelf: 'stretch' },
  storage: {
    padding: transitSpace[4],
    borderRadius: transitRadius.card,
    gap: transitSpace[3],
  },
  storageText: {
    fontSize: transitType.support.fontSize,
    lineHeight: transitType.support.lineHeight,
  },
});
