import { useLocale } from '@/features/localization/localeState';
import { useRef, useState } from 'react';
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

export function AccountScreen() {
  const user = useTripStore((state) => state.currentUser);
  return <AccountPanel key={user?.id || 'none'} />;
}
function AccountPanel() {
  useLocale();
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
    <PlannerScreen title={tp('account')} root testID="planner-account">
      <PlannerCard>
        <PlannerText role="title">
          {tp(guest ? 'guestStorage' : 'cloudStorage')}
        </PlannerText>
        <PlannerText role="support" muted>
          {tp(guest ? 'guestNote' : 'cloudNote')}
        </PlannerText>
      </PlannerCard>
      <PlannerButton
        copy={guest ? 'google' : 'import'}
        primary
        onPress={() => router.push(guest ? '/login' : '/local-records')}
      />
      <PlannerButton copy="language" onPress={() => setLanguage(true)} />
      <PlannerButton copy="help" onPress={() => router.push('/planner/help')} />
      <PlannerButton
        copy="policy"
        onPress={() => router.push('/planner/policy')}
      />
      {!guest ? (
        <>
          <PlannerButton copy="logout" onPress={() => setLogout(true)} />
          <PlannerButton
            copy="deleteAccount"
            danger
            onPress={() => router.push('/account')}
          />
        </>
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
          <PlannerButton copy="google" onPress={() => router.push('/login')} />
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
              copy="google"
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
