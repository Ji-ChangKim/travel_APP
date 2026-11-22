import { useLocale } from '@/features/localization/localeState';
import { useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useTripStore } from '@/stores/useTripStore';
import {
  tripListQueryOptions,
  workspaceQueryOptions,
} from '@/features/workspace/shared/manager/tripQueries';
import { tp } from '@/features/localization/plannerCopy';
import ActionSheet from '@/components/ui/ActionSheet';
import {
  readOwnedPlaces,
  readPlanner,
  type OwnedPlace,
} from '../manager/plannerRepository';
import { plannerKey, usePlannerStore } from '../manager/plannerStore';
import {
  searchGoogleDisplay,
  useGooglePlaceDisplay,
} from '../manager/googlePlaceDisplay';
import {
  googleVisitFields,
  type PlannerGooglePlace,
} from '../model/googlePlace';
import GooglePlaceAttribution from './GooglePlaceAttribution';
import PlaceDetailsSheet, { type PlaceDetail } from './PlaceDetailsSheet';
import {
  PlannerButton,
  PlannerEmpty,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import {
  PlaceSearchControls,
  PlaceSearchResult,
  PlaceSearchResults,
} from './PlaceSearchPresentation';
import { Platform, View } from 'react-native';

function PlaceSearchPanel({ root = true }: { root?: boolean }) {
  const language = useLocale();
  const cache = useQueryClient();
  const user = useTripStore((state) => state.currentUser);
  const owner = user?.id || '';
  const member = Boolean(user && user.authProvider !== 'guest');
  const [source, setSource] = useState<'google' | 'own'>(
    member ? 'google' : 'own',
  );
  const generation = usePlannerStore((state) => state.generation);
  const params = useLocalSearchParams<{ tripId?: string; dayId?: string }>();
  const router = useRouter();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<OwnedPlace | null>(null);
  const [selectedGoogle, setSelectedGoogle] =
    useState<PlannerGooglePlace | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const selectedDisplay = useGooglePlaceDisplay(
    selected ? [selected.visit] : [],
  );
  const [targetOpen, setTargetOpen] = useState(false);
  const [manual, setManual] = useState<'manual' | 'maps' | null>(null);
  const [target, setTarget] = useState(params.tripId || '');
  const [chosenDayId, setDayId] = useState(params.dayId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<
    'placeLimit' | 'targetReadOnly' | 'loadFailed' | null
  >(null);
  const places = useQuery({
    queryKey: ['planner-owned-places', owner, search],
    enabled: Boolean(owner && source === 'own'),
    networkMode: 'always',
    retry: false,
    queryFn: () => readOwnedPlaces(owner, search),
  });
  const google = useQuery({
    queryKey: ['planner-google-search', owner, language, search],
    enabled:
      member &&
      source === 'google' &&
      search.trim().length >= 2 &&
      search.trim().length <= 100,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) =>
      searchGoogleDisplay(owner, search, language, signal),
  });
  const trips = useQuery({
    ...tripListQueryOptions(owner),
    enabled: Boolean(owner && targetOpen),
    networkMode: 'always',
  });
  const storedSession = usePlannerStore(
    (state) => state.sessions[plannerKey(owner, target)],
  );
  const workspace = useQuery({
    ...workspaceQueryOptions(owner, target),
    enabled: Boolean(owner && targetOpen && target && !storedSession),
    networkMode: 'always',
  });
  const snapshot = storedSession?.draft || workspace.data;
  const dayId = snapshot?.days.some((day) => day.id === chosenDayId)
    ? chosenDayId
    : snapshot?.days[0]?.id || '';
  const ownDisplay = selectedDisplay.visits[0];
  const ownGoogle = selectedDisplay.places.find(
    (place) => place?.id === selected?.visit.googlePlaceId,
  );
  const detail: PlaceDetail | null = selectedGoogle
    ? {
        id: selectedGoogle.id,
        title: selectedGoogle.title,
        address: selectedGoogle.address,
        location: selectedGoogle.location,
        googlePlaceId: selectedGoogle.id,
        source: 'google-live',
        attributions: selectedGoogle.attributions,
      }
    : selected && ownDisplay
      ? {
          id: selected.visit.id,
          title: ownDisplay.title,
          address: ownDisplay.address,
          location: ownDisplay.location,
          googlePlaceId: selected.visit.googlePlaceId,
          source: selected.visit.googlePlaceId
            ? ownGoogle
              ? 'google-live'
              : 'google-linked'
            : 'user',
          attributions: ownGoogle?.attributions,
          userLabel: selected.visit.googlePlaceId
            ? selected.visit.title
            : undefined,
        }
      : null;

  async function add() {
    if (!user || !target || !dayId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const key = plannerKey(owner, target);
      let session = usePlannerStore.getState().sessions[key];
      if (!session) {
        const saved = await readPlanner(owner, target, generation);
        session = {
          owner,
          routeId: target,
          draft: saved,
          baseline: saved,
          dayId,
          selectedVisitId: null,
          pending: null,
          status: 'saved',
        };
        if (
          useTripStore.getState().currentUser?.id !== owner ||
          usePlannerStore.getState().generation !== generation
        )
          return;
        usePlannerStore.getState().set(key, session);
      }
      if (
        useTripStore.getState().currentUser?.id !== owner ||
        usePlannerStore.getState().generation !== generation ||
        session.pending ||
        session.status === 'saving' ||
        session.draft.trip.status === 'ARCHIVED' ||
        session.draft.myRole !== 'owner' ||
        !session.draft.days.some((day) => day.id === dayId)
      )
        throw new Error('TARGET_NOT_WRITABLE');
      if (
        session.draft.itinerary.filter((item) => item.dayId === dayId).length >=
        20
      )
        throw new Error('PLACE_LIMIT');
      if ((selected || selectedGoogle) && !manual) {
        const visit = {
          ...(selectedGoogle
            ? {
                ...googleVisitFields(selectedGoogle.id, search),
                type: 'PLACE' as const,
                durationMinutes: null,
              }
            : selected!.visit),
          id: Crypto.randomUUID(),
          dayId,
          sortOrder:
            session.draft.itinerary.filter((item) => item.dayId === dayId)
              .length + 1,
          memo: null,
          timeSlot: null,
        };
        usePlannerStore.getState().patch(key, (previous) => ({
          ...previous,
          status: 'draft',
          dayId,
          draft: {
            ...previous.draft,
            itinerary: [...previous.draft.itinerary, visit],
          },
        }));
      }
      setTargetOpen(false);
      setDetailsOpen(false);
      setSelected(null);
      setSelectedGoogle(null);
      const destination = {
        pathname: '/trips/[id]',
        params: {
          id: target,
          ...(manual === 'manual'
            ? { manual: Crypto.randomUUID() }
            : manual === 'maps'
              ? { importPlace: Crypto.randomUUID() }
              : {}),
        },
      } as const;
      if (root) router.push(destination);
      else router.dismissTo(destination);
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message === 'PLACE_LIMIT'
          ? 'placeLimit'
          : failure instanceof Error &&
              failure.message === 'TARGET_NOT_WRITABLE'
            ? 'targetReadOnly'
            : 'loadFailed',
      );
    } finally {
      setBusy(false);
    }
  }
  function chooseTarget(isManual: 'manual' | 'maps' | null) {
    setManual(isManual);
    setTargetOpen(true);
    setError(null);
  }
  return (
    <PlannerScreen
      title={tp('places')}
      root={root}
      testID="planner-place-search"
    >
      <PlaceSearchControls
        input={input}
        onInput={setInput}
        onSearch={() => setSearch(input)}
        onClear={() => {
          setInput('');
          setSearch('');
        }}
        searchDisabled={
          source === 'google' &&
          (input.trim().length < 2 || input.trim().length > 100)
        }
        member={member}
        source={source}
        onSource={setSource}
      />
      <PlannerText role="support" muted>
        {tp(source === 'google' ? 'googleSearchCopy' : 'ownPlacesCopy')}
      </PlannerText>
      {!member ? <PlannerNotice copy="guestSearchCopy" /> : null}
      {source === 'google' ? (
        google.isLoading ? (
          <PlannerLoading />
        ) : google.error ? (
          <>
            <PlannerNotice copy="queryFailed" warning />
            <PlannerButton copy="retry" onPress={() => void google.refetch()} />
          </>
        ) : google.data ? (
          <>
            <GooglePlaceAttribution />
            <PlaceSearchResults count={google.data.length}>
              {!google.data.length ? (
                <PlannerEmpty copy="noPlaces" />
              ) : (
                google.data.map((place) => (
                  <PlaceSearchResult
                    key={place.id}
                    title={place.title}
                    address={place.address}
                    onOpen={() => {
                      setDetailsOpen(true);
                      setSelected(null);
                      setSelectedGoogle(place);
                    }}
                    onAdd={() => {
                      setDetailsOpen(false);
                      setSelected(null);
                      setSelectedGoogle(place);
                      chooseTarget(null);
                    }}
                    attribution={
                      <GooglePlaceAttribution
                        attributions={place.attributions}
                      />
                    }
                  />
                ))
              )}
            </PlaceSearchResults>
          </>
        ) : (
          <PlannerNotice copy="googleSearchHint" />
        )
      ) : places.isLoading ? (
        <PlannerLoading />
      ) : places.error ? (
        <>
          <PlannerNotice copy="queryFailed" warning />
          <PlannerButton copy="retry" onPress={() => void places.refetch()} />
        </>
      ) : (
        <PlaceSearchResults count={places.data?.length ?? 0}>
          {!places.data?.length ? (
            <PlannerEmpty copy="emptyOwnPlaces" icon="location-outline" />
          ) : (
            places.data.map((item) => (
              <PlaceSearchResult
                key={`${item.tripId}:${item.visit.id}`}
                title={item.visit.title}
                address={item.visit.address}
                context={[item.country, item.city].filter(Boolean).join(' · ')}
                onOpen={() => {
                  setDetailsOpen(true);
                  setSelectedGoogle(null);
                  setSelected(item);
                }}
                onAdd={() => {
                  setDetailsOpen(false);
                  setSelectedGoogle(null);
                  setSelected(item);
                  chooseTarget(null);
                }}
              />
            ))
          )}
        </PlaceSearchResults>
      )}
      <PlannerButton
        copy="manual"
        icon="create-outline"
        onPress={() => chooseTarget('manual')}
      />
      <PlannerButton
        copy="mapsImport"
        icon="map-outline"
        onPress={() => chooseTarget('maps')}
      />
      <PlaceDetailsSheet
        visible={
          detailsOpen && Boolean(selected || selectedGoogle) && !targetOpen
        }
        place={detail}
        onClose={() => {
          setDetailsOpen(false);
          setSelected(null);
          setSelectedGoogle(null);
        }}
        onAdd={() => chooseTarget(null)}
        onViewOriginal={
          selected
            ? () => {
                setDetailsOpen(false);
                setSelected(null);
                router.push({
                  pathname: '/trips/[id]',
                  params: {
                    id: selected.tripId,
                    visitId: selected.visit.id,
                    detailIntent: Crypto.randomUUID(),
                  },
                });
              }
            : undefined
        }
        loading={
          Boolean(selected?.visit.googlePlaceId) && selectedDisplay.loading
        }
        failed={
          Boolean(selected?.visit.googlePlaceId) &&
          !ownGoogle &&
          selectedDisplay.failed
        }
        onRetry={
          selected?.visit.googlePlaceId && member
            ? () =>
                cache.refetchQueries(
                  {
                    queryKey: [
                      'planner-google-display',
                      owner,
                      language,
                      selected.visit.googlePlaceId,
                    ],
                    exact: true,
                  },
                  { throwOnError: true },
                )
            : undefined
        }
      />
      <ActionSheet
        visible={targetOpen}
        title={tp('targetTrip')}
        onClose={() => {
          if (!busy) {
            setTargetOpen(false);
            if (!detailsOpen) {
              setSelected(null);
              setSelectedGoogle(null);
            }
          }
        }}
        dismissDisabled={busy}
      >
        <PlannerText role="support">{tp('targetChooseCopy')}</PlannerText>
        {storedSession && !storedSession.baseline ? (
          <PlannerButton
            label={`${storedSession.draft.trip.title} · ${tp('draft')}`}
            primary
            onPress={() => undefined}
          />
        ) : null}
        {trips.isLoading ? (
          <PlannerLoading />
        ) : trips.error ? (
          <PlannerNotice copy="loadFailed" warning />
        ) : !trips.data?.length && !storedSession ? (
          <PlannerEmpty
            copy="noTrips"
            action={
              <PlannerButton
                copy="create"
                onPress={() => {
                  setTargetOpen(false);
                  router.push('/new-trip');
                }}
              />
            }
          />
        ) : (
          trips.data?.map((trip) => (
            <PlannerButton
              key={trip.id}
              label={`${trip.title} · ${trip.city}`}
              primary={target === trip.id}
              onPress={() => {
                setTarget(trip.id);
                setDayId('');
              }}
            />
          ))
        )}
        {target && workspace.isLoading && !storedSession ? (
          <PlannerLoading />
        ) : null}
        <View style={plannerUi.row}>
          {snapshot?.days.map((day) => (
            <PlannerButton
              key={day.id}
              label={tp('dayLabel', day.dayNumber)}
              primary={day.id === dayId}
              onPress={() => setDayId(day.id)}
            />
          ))}
        </View>
        {workspace.error ? <PlannerNotice copy="loadFailed" warning /> : null}
        {error ? <PlannerNotice copy={error} warning /> : null}
        <PlannerButton
          copy={manual ? 'continue' : 'addPlace'}
          primary
          disabled={!snapshot || !dayId}
          loading={busy}
          onPress={() => void add()}
        />
      </ActionSheet>
    </PlannerScreen>
  );
}

const subscribeHydration = () => () => undefined;
const clientHydrated = () => true;
const serverHydrated = () => false;

export default function PlaceSearchScreen({ root = true }: { root?: boolean }) {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydrated,
    serverHydrated,
  );
  const owner = useTripStore((state) => state.currentUser?.id);
  const generation = usePlannerStore((state) => state.generation);
  // Web의 아이콘 글꼴 등록 순서와 무관하게 첫 서버/클라이언트 본문을 맞춘다.
  if (Platform.OS === 'web' && !hydrated)
    return (
      <PlannerScreen
        title={tp('places')}
        root={root}
        testID="planner-place-search"
      >
        <PlannerLoading />
      </PlannerScreen>
    );
  return (
    <PlaceSearchPanel key={`${owner || 'none'}:${generation}`} root={root} />
  );
}
