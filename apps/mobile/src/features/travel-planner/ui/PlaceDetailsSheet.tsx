import { useLayoutEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { WorkspaceSchedule } from '@wherego/domain';
import ActionSheet from '@/components/ui/ActionSheet';
import { useLocale } from '@/features/localization/localeState';
import { useTripStore } from '@/stores/useTripStore';
import { usePlannerStore } from '../manager/plannerStore';
import type { PlannerGooglePlace } from '../model/googlePlace';
import GooglePlaceAttribution from './GooglePlaceAttribution';
import {
  PlannerButton,
  PlannerNotice,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import copy from './placeDetailsCopy.json';

export type PlaceDetail = Pick<
  WorkspaceSchedule,
  'id' | 'title' | 'address' | 'location' | 'googlePlaceId'
> & {
  source: 'user' | 'google-live' | 'google-linked';
  attributions?: PlannerGooglePlace['attributions'];
  userLabel?: string;
};

type Props = {
  visible: boolean;
  place: PlaceDetail | null;
  onClose: () => void;
  onAdd?: () => void;
  onEditVisit?: () => void;
  onCorrect?: () => void;
  onViewOriginal?: () => void;
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => Promise<unknown>;
};

export default function PlaceDetailsSheet(props: Props) {
  const owner = useTripStore((state) => state.currentUser?.id);
  const generation = usePlannerStore((state) => state.generation);
  if (!props.visible || !props.place) return null;
  return (
    <PlaceDetailsContent
      key={`${owner || 'none'}:${generation}:${props.place.id}`}
      {...props}
      place={props.place}
    />
  );
}

function PlaceDetailsContent({
  place,
  onClose,
  onAdd,
  onEditVisit,
  onCorrect,
  onViewOriginal,
  loading = false,
  failed = false,
  onRetry,
}: Omit<Props, 'visible' | 'place'> & { place: PlaceDetail }) {
  const c = copy[useLocale()];
  const owner = useTripStore((state) => state.currentUser?.id);
  const generation = usePlannerStore((state) => state.generation);
  const [busy, setBusy] = useState<'map' | 'copy' | 'refresh' | null>(null);
  const [result, setResult] = useState<
    'copied' | 'copyFailed' | 'mapFailed' | 'detailsFailed' | null
  >(null);
  const scope = useRef(0);
  const locked = useRef(false);
  useLayoutEffect(() => {
    return () => {
      scope.current += 1;
    };
  }, []);

  function current(token: number): boolean {
    return (
      scope.current === token &&
      useTripStore.getState().currentUser?.id === owner &&
      usePlannerStore.getState().generation === generation
    );
  }
  async function act(kind: 'map' | 'copy' | 'refresh') {
    if (locked.current || (kind === 'copy' && !place.address.trim())) return;
    const token = scope.current;
    locked.current = true;
    setBusy(kind);
    setResult(null);
    try {
      if (kind === 'refresh') {
        await onRetry?.();
      } else if (kind === 'copy') {
        if (!(await Clipboard.setStringAsync(place.address)))
          throw new Error('COPY_FAILED');
        if (current(token)) setResult('copied');
      } else {
        const query = place.location
          ? `${place.location.latitude},${place.location.longitude}`
          : place.address || place.title;
        const placeId = place.googlePlaceId
          ? `&query_place_id=${encodeURIComponent(place.googlePlaceId)}`
          : '';
        await Linking.openURL(
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}${placeId}`,
        );
      }
    } catch {
      if (current(token))
        setResult(
          kind === 'copy'
            ? 'copyFailed'
            : kind === 'map'
              ? 'mapFailed'
              : 'detailsFailed',
        );
    } finally {
      if (current(token)) {
        locked.current = false;
        setBusy(null);
      }
    }
  }

  return (
    <ActionSheet
      visible
      title={c.title}
      onClose={onClose}
      dismissDisabled={Boolean(busy)}
    >
      <View testID="planner-place-details" style={plannerUi.gap}>
        <PlannerText role="title">{place?.title}</PlannerText>
        {place?.userLabel && place.userLabel !== place.title ? (
          <PlannerText role="support">
            {c.yourLabel}: {place.userLabel}
          </PlannerText>
        ) : null}
        <PlannerText>{place?.address || c.noAddress}</PlannerText>
        <PlannerText role="support" muted>
          {place?.location
            ? `${c.latitude}: ${place.location.latitude} · ${c.longitude}: ${place.location.longitude}`
            : c.noCoordinates}
        </PlannerText>
        {place?.source === 'user' ? (
          <PlannerText role="support" muted>
            {c.userSource}
          </PlannerText>
        ) : (
          <>
            <GooglePlaceAttribution attributions={place?.attributions} />
            <PlannerNotice>
              {place?.source === 'google-live'
                ? c.googleSource
                : c.googleLinked}
            </PlannerNotice>
          </>
        )}
        {loading || busy === 'refresh' ? (
          <PlannerNotice>{c.detailsLoading}</PlannerNotice>
        ) : null}
        {failed || result === 'detailsFailed' ? (
          <>
            <PlannerNotice warning>{c.detailsFailed}</PlannerNotice>
            {onRetry ? (
              <PlannerButton
                label={c.retryDetails}
                onPress={() => void act('refresh')}
                disabled={Boolean(busy)}
                loading={busy === 'refresh'}
              />
            ) : null}
          </>
        ) : null}
        <PlannerButton
          label={c.openMap}
          icon="map-outline"
          onPress={() => void act('map')}
          disabled={Boolean(busy)}
          loading={busy === 'map'}
        />
        <PlannerButton
          label={c.copyAddress}
          icon="copy-outline"
          onPress={() => void act('copy')}
          disabled={Boolean(busy) || !place?.address.trim()}
          loading={busy === 'copy'}
        />
        {result && result !== 'detailsFailed' ? (
          <PlannerNotice warning={result !== 'copied'}>
            {c[result]}
          </PlannerNotice>
        ) : null}
        {onAdd ? (
          <PlannerButton
            label={c.addPlace}
            primary
            onPress={onAdd}
            disabled={Boolean(busy)}
          />
        ) : null}
        {onEditVisit ? (
          <PlannerButton
            label={c.editVisit}
            primary
            onPress={onEditVisit}
            disabled={Boolean(busy)}
          />
        ) : null}
        {onCorrect && place?.source === 'user' ? (
          <PlannerButton
            label={c.correctPlace}
            onPress={onCorrect}
            disabled={Boolean(busy)}
          />
        ) : null}
        {onViewOriginal ? (
          <PlannerButton
            label={c.viewOriginal}
            onPress={onViewOriginal}
            disabled={Boolean(busy)}
          />
        ) : null}
      </View>
    </ActionSheet>
  );
}
