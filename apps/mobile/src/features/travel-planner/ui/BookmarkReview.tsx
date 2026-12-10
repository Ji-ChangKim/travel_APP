import { useState } from 'react';
import { useLocale } from '@/features/localization/localeState';
import type { BookmarkCandidate } from '../manager/previewBookmarks';
import type { ManualPlaceValues } from './PlannerSheets';
import {
  PlannerButton,
  PlannerCard,
  PlannerNotice,
  PlannerText,
} from './PlannerUi';
import copy from './bookmarkImportCopy.json';

export default function BookmarkReview({
  candidates,
  capacity,
  onConfirm,
}: {
  candidates: BookmarkCandidate[];
  capacity: number;
  onConfirm: (places: ManualPlaceValues[]) => void;
}) {
  const c = copy[useLocale()];
  const [excluded, setExcluded] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);
  const places = candidates.flatMap((candidate, index) =>
    candidate.status === 'ready' && !excluded.includes(index)
      ? [candidate.value]
      : [],
  );

  function apply() {
    try {
      onConfirm(places);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <PlannerNotice>
        {c.summary
          .replace('{count}', String(places.length))
          .replace('{capacity}', String(capacity))}
      </PlannerNotice>
      {candidates.map((candidate, index) => (
        <PlannerCard key={index}>
          <PlannerText role="item">{candidate.label}</PlannerText>
          {candidate.status === 'ready' ? (
            <PlannerButton
              label={excluded.includes(index) ? c.include : c.exclude}
              quiet
              onPress={() => {
                setFailed(false);
                setExcluded((previous) =>
                  previous.includes(index)
                    ? previous.filter((item) => item !== index)
                    : [...previous, index],
                );
              }}
            />
          ) : (
            <PlannerText role="support">{c[candidate.status]}</PlannerText>
          )}
        </PlannerCard>
      ))}
      {places.length > capacity ? (
        <PlannerNotice warning>{c.noRoom}</PlannerNotice>
      ) : null}
      {failed ? <PlannerNotice warning>{c.failed}</PlannerNotice> : null}
      <PlannerButton
        label={c.apply}
        primary
        disabled={!places.length || places.length > capacity}
        onPress={apply}
      />
    </>
  );
}
