import { useLayoutEffect, useRef, useState } from 'react';
import { isShortMapsUrl, sharedMapsUrl } from '@wherego/validation';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useLocale } from '@/features/localization/localeState';
import { pendingMapsShare } from '@/features/workspace/hub/model/mapsShare';
import { importMapsLink } from '@/features/workspace/schedule/manager/mapsLinkImport';
import { useTripStore } from '@/stores/useTripStore';
import { usePlannerStore } from '../manager/plannerStore';
import { ManualPlaceSheet, type ManualPlaceValues } from './PlannerSheets';
import {
  PlannerButton,
  PlannerCard,
  PlannerInput,
  PlannerNotice,
  PlannerText,
} from './PlannerUi';
import copy from './mapsImportCopy.json';
import batchCopy from './bookmarkImportCopy.json';
import BookmarkReview from './BookmarkReview';
import {
  bookmarkCsv,
  bookmarkLimit,
  bookmarkLinks,
  type BookmarkSource,
} from '../model/bookmarkImport';
import {
  pickBookmarkCsv,
  previewBookmarks,
  type BookmarkCandidate,
} from '../manager/previewBookmarks';

export type MapsImportSheetProps = {
  visible: boolean;
  owner: string;
  onClose: () => void;
  onConfirm: (value: ManualPlaceValues) => void;
  onConfirmMany: (values: ManualPlaceValues[]) => void;
  existing: readonly string[];
  capacity: number;
};
type Candidate = {
  owner: string;
  value: ManualPlaceValues;
  shortened: boolean;
};

export default function MapsImportSheet({
  visible,
  owner,
  onClose,
  onConfirm,
  onConfirmMany,
  existing,
  capacity,
}: MapsImportSheetProps) {
  const locale = useLocale();
  const c = copy[locale];
  const batchLabels = batchCopy[locale];
  const generation = usePlannerStore((state) => state.generation);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [batch, setBatch] = useState<BookmarkCandidate[] | null>(null);
  const [batchError, setBatchError] = useState<'badFile' | 'limit' | null>(
    null,
  );
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [editingCandidate, setEditingCandidate] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const baseline = useRef('');
  const scope = useRef(0);
  const requestBusy = useRef(false);
  const edited = useRef(false);
  const accepted = useRef(false);
  const opening = useRef({ visible: false, owner: '', generation: -1 });

  useLayoutEffect(() => {
    const token = ++scope.current;
    const shouldReset =
      visible &&
      (!opening.current.visible ||
        opening.current.owner !== owner ||
        opening.current.generation !== generation);
    opening.current = { visible, owner, generation };
    if (shouldReset) {
      baseline.current = '';
      edited.current = false;
      accepted.current = false;
      requestBusy.current = false;
      setText('');
      setBusy(false);
      setError(false);
      setCandidate(null);
      setBatch(null);
      setBatchError(null);
      setEditingCandidate(false);
      setDiscardOpen(false);
      void pendingMapsShare().then((saved) => {
        if (
          scope.current !== token ||
          edited.current ||
          usePlannerStore.getState().generation !== generation ||
          useTripStore.getState().currentUser?.id !== owner
        )
          return;
        baseline.current = saved;
        setText(saved);
      });
    }
    return () => {
      scope.current += 1;
    };
  }, [visible, owner, generation]);

  function requestClose() {
    if (requestBusy.current) return;
    if (text !== baseline.current || batch) setDiscardOpen(true);
    else onClose();
  }
  function isCurrent(token: number) {
    return (
      scope.current === token &&
      usePlannerStore.getState().generation === generation &&
      useTripStore.getState().currentUser?.id === owner
    );
  }

  async function reviewBatch(input: BookmarkSource[] | 'csv') {
    if (requestBusy.current || !visible || !isCurrent(scope.current)) return;
    const token = ++scope.current;
    requestBusy.current = true;
    setBusy(true);
    setBatchError(null);
    setError(false);
    try {
      let sources = input;
      if (input === 'csv') {
        const file = await pickBookmarkCsv();
        if (file === null || !isCurrent(token)) return;
        sources = bookmarkCsv(file);
      }
      if (sources === 'csv') return;
      setCandidate(null);
      setBatch(null);
      if (!sources.length || sources.length > bookmarkLimit) {
        setBatchError(sources.length ? 'limit' : 'badFile');
        return;
      }
      const candidates = await previewBookmarks(sources, owner, existing);
      if (isCurrent(token)) setBatch(candidates);
    } catch {
      if (isCurrent(token)) setBatchError('badFile');
    } finally {
      if (scope.current === token) {
        requestBusy.current = false;
        setBusy(false);
      }
    }
  }

  async function preview() {
    const sources = bookmarkLinks(text);
    if (sources.length > 1) return reviewBatch(sources);
    if (
      requestBusy.current ||
      !visible ||
      usePlannerStore.getState().generation !== generation ||
      useTripStore.getState().currentUser?.id !== owner
    )
      return;
    const token = ++scope.current;
    requestBusy.current = true;
    setBusy(true);
    setError(false);
    try {
      const shortened = isShortMapsUrl(new URL(sharedMapsUrl(text)));
      const place = await importMapsLink(text, owner);
      // 계정 전환·닫기 후 도착한 후보는 다음 화면이나 다른 계정에 전달하지 않는다.
      if (
        scope.current !== token ||
        usePlannerStore.getState().generation !== generation ||
        useTripStore.getState().currentUser?.id !== owner
      )
        return;
      setCandidate({
        owner,
        shortened,
        value: {
          title: place.query,
          address: place.address || '',
          latitude: place.latitude?.toString() ?? '',
          longitude: place.longitude?.toString() ?? '',
        },
      });
    } catch {
      if (
        scope.current === token &&
        usePlannerStore.getState().generation === generation &&
        useTripStore.getState().currentUser?.id === owner
      )
        setError(true);
    } finally {
      if (scope.current === token) {
        requestBusy.current = false;
        setBusy(false);
      }
    }
  }

  const activeCandidate = candidate?.owner === owner ? candidate : null;
  return (
    <>
      <ActionSheet
        visible={visible && !editingCandidate}
        title={c.title}
        onClose={requestClose}
        dismissDisabled={busy || discardOpen}
      >
        <PlannerText>{batchLabels.help}</PlannerText>
        <PlannerInput
          label={c.label}
          placeholder={c.placeholder}
          value={text}
          multiline
          maxLength={32768}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          onChangeText={(value) => {
            edited.current = true;
            setText(value);
            setError(false);
            setCandidate(null);
            setBatch(null);
            setBatchError(null);
          }}
        />
        {busy ? <PlannerNotice>{c.busy}</PlannerNotice> : null}
        {error ? <PlannerNotice warning>{c.error}</PlannerNotice> : null}
        {batchError ? (
          <PlannerNotice warning>{batchLabels[batchError]}</PlannerNotice>
        ) : null}
        <PlannerButton
          label={batchLabels.choose}
          icon="document-outline"
          disabled={busy}
          onPress={() => void reviewBatch('csv')}
        />
        {batch ? (
          <BookmarkReview
            candidates={batch}
            capacity={capacity}
            onConfirm={(places) => {
              if (!visible || !isCurrent(scope.current))
                throw new Error('ACCOUNT_CHANGED');
              onConfirmMany(places);
              onClose();
            }}
          />
        ) : null}
        {activeCandidate ? (
          <PlannerCard>
            <PlannerNotice>
              {activeCandidate.shortened ? c.shortSource : c.source}
            </PlannerNotice>
            <PlannerText role="item">
              {activeCandidate.value.title || c.missingName}
            </PlannerText>
            <PlannerText role="support">
              {activeCandidate.value.address || c.missingAddress}
            </PlannerText>
            <PlannerButton
              label={c.confirmDetails}
              primary
              onPress={() => setEditingCandidate(true)}
            />
          </PlannerCard>
        ) : null}
        <PlannerNotice>{c.draft}</PlannerNotice>
        {!activeCandidate && !batch ? (
          <PlannerButton
            label={c.preview}
            primary
            loading={busy}
            disabled={busy || !text.trim()}
            onPress={() => void preview()}
          />
        ) : null}
        <PlannerButton
          label={c.cancel}
          quiet
          disabled={busy}
          onPress={requestClose}
        />
      </ActionSheet>
      {activeCandidate ? (
        <ManualPlaceSheet
          visible={visible && editingCandidate}
          initial={activeCandidate.value}
          onConfirm={(value) => {
            if (
              !visible ||
              opening.current.owner !== owner ||
              usePlannerStore.getState().generation !== generation ||
              useTripStore.getState().currentUser?.id !== owner
            )
              throw new Error('ACCOUNT_CHANGED');
            onConfirm(value);
            accepted.current = true;
          }}
          onClose={() => {
            if (accepted.current) onClose();
            else setEditingCandidate(false);
          }}
        />
      ) : null}
      <ConfirmDialog
        visible={visible && discardOpen}
        showCloseButton={false}
        title={c.leaveTitle}
        description={c.leaveDescription}
        onClose={() => setDiscardOpen(false)}
        actions={[
          {
            label: c.keepEditing,
            variant: 'primary',
            onPress: () => setDiscardOpen(false),
          },
          {
            label: c.discard,
            variant: 'danger',
            onPress: () => {
              setDiscardOpen(false);
              onClose();
            },
          },
        ]}
      />
    </>
  );
}
