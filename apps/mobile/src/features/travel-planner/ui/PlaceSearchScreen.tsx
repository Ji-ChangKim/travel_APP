import { useLocale } from '@/features/localization/localeState';
import { useEffect, useRef, useState } from 'react';
import { useWebHydrated } from '@/components/navigation/useWebHydrated';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useAuthReady } from '@/features/auth/manager/authReadiness';
import { useTripStore } from '@/stores/useTripStore';
import {
  tripListQueryOptions,
  workspaceQueryOptions,
} from '@/features/workspace/shared/manager/tripQueries';
import { tp } from '@/features/localization/plannerCopy';
import ActionSheet from '@/components/ui/ActionSheet';
import DesignButton from '@/components/ui/DesignButton';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  readOwnedPlaces,
  readPlanner,
  type OwnedPlace,
} from '../manager/plannerRepository';
import { plannerKey, usePlannerStore } from '../manager/plannerStore';
import {
  searchGoogleDisplay,
  useGooglePlaceDisplay,
  type PlaceSearchCategory,
} from '../manager/googlePlaceDisplay';
import {
  googleVisitFields,
  type PlannerGooglePlace,
} from '../model/googlePlace';
import GooglePlaceAttribution from './GooglePlaceAttribution';
import PlaceDetailsSheet, { type PlaceDetail } from './PlaceDetailsSheet';
import SavedPlaceGroups from './SavedPlaceGroups';
import layoutCopy from './placeSearchLayoutCopy.json';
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
  PlaceCategoryChips,
  PlaceSearchControls,
  PlaceSearchResult,
  PlaceSearchResults,
} from './PlaceSearchPresentation';
import { Linking, View } from 'react-native';
import { interpolate } from '@/features/localization/localeModel';
import { destinationForDay } from '@wherego/domain';

const LIVE_SEARCH_MS = 600;
const JAMO = /[\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uD7B0-\uD7FF]/;

// 입력을 덮어쓰지 않는다. 조합 중간 값은 서버로 보내지 않는다.
function normalizedSearch(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ');
}

function PlaceSearchPanel({ root = true }: { root?: boolean }) {
  const language = useLocale();
  const c = layoutCopy[language];
  const { color } = useTransitTheme();
  const cache = useQueryClient();
  const user = useTripStore((state) => state.currentUser);
  const owner = user?.id || '';
  const member = Boolean(user && user.authProvider !== 'guest');
  const [source, setSource] = useState<'google' | 'own'>(
    member ? 'google' : 'own',
  );
  const generation = usePlannerStore((state) => state.generation);
  const params = useLocalSearchParams<{
    tripId?: string;
    dayId?: string;
    query?: string;
  }>();
  const router = useRouter();
  const initialQuery =
    params.tripId && typeof params.query === 'string'
      ? params.query.trim().slice(0, 100)
      : '';
  const [input, setInput] = useState(initialQuery);
  const [inputSeed, setInputSeed] = useState(initialQuery);
  const [inputKey, setInputKey] = useState(0);
  const [search, setSearch] = useState(initialQuery);
  const live = !root && member && source === 'google';
  const normalized = normalizedSearch(input);
  const validLiveQuery =
    normalized.length >= 2 &&
    normalized.length <= 100 &&
    !JAMO.test(normalized);
  const pendingLiveQuery = live && validLiveQuery && search !== normalized;
  useEffect(() => {
    if (!pendingLiveQuery) return;
    const timeout = setTimeout(() => setSearch(normalized), LIVE_SEARCH_MS);
    return () => clearTimeout(timeout);
  }, [normalized, pendingLiveQuery]);
  const [recent, setRecent] = useState<string[]>([]);
  // Figma 08 카테고리 칩. 빈 값은 전체다.
  const [category, setCategory] = useState<PlaceSearchCategory | ''>('');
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
  const adding = useRef(false);
  const [notice, setNotice] = useState('');
  const [mapsOpenFailed, setMapsOpenFailed] = useState(false);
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
  const entrySession = usePlannerStore(
    (state) => state.sessions[plannerKey(owner, params.tripId || '')],
  );
  const entryQuery = useQuery({
    ...workspaceQueryOptions(owner, params.tripId || ''),
    enabled: Boolean(owner && params.tripId && !entrySession),
    networkMode: 'always',
  });
  const entry = entrySession?.draft || entryQuery.data;
  const entryDay = entry?.days.find((day) => day.id === params.dayId);
  const city =
    entry && entryDay
      ? destinationForDay(entry, entryDay.id).city
      : entry?.trip.city;
  const localQuery =
    city &&
    search &&
    !search.toLocaleLowerCase().includes(city.toLocaleLowerCase())
      ? [search, city].join(' ').slice(0, 100)
      : search;
  const google = useQuery({
    queryKey: ['planner-google-search', owner, language, localQuery, category],
    enabled:
      member &&
      source === 'google' &&
      (!live || (validLiveQuery && !pendingLiveQuery)) &&
      search.trim().length >= 2 &&
      search.trim().length <= 100,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) =>
      searchGoogleDisplay(
        owner,
        localQuery,
        language,
        signal,
        category || undefined,
      ),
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
    : chosenDayId
      ? ''
      : snapshot?.days[0]?.id || '';
  const itinerary =
    root && params.tripId && entry
      ? [entry.trip.title, entryDay ? tp('dayLabel', entryDay.dayNumber) : '']
          .filter(Boolean)
          .join(' · ')
      : undefined;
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

  async function add({
    trip = target,
    day = dayId,
    action = manual,
    ownPlace = selected,
    googlePlace = selectedGoogle,
    quick = false,
  } = {}) {
    if (!user || !trip || !day || adding.current) return;
    adding.current = true;
    setBusy(true);
    setError(null);
    try {
      const key = plannerKey(owner, trip);
      let session = usePlannerStore.getState().sessions[key];
      if (!session) {
        const saved = await readPlanner(owner, trip, generation);
        session = {
          owner,
          routeId: trip,
          draft: saved,
          baseline: saved,
          dayId: day,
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
        !session.draft.days.some((entry) => entry.id === day)
      )
        throw new Error('TARGET_NOT_WRITABLE');
      const dayItems = session.draft.itinerary.filter(
        (item) => item.dayId === day,
      );
      const placeId = googlePlace?.id || ownPlace?.visit.googlePlaceId;
      if (
        quick &&
        !action &&
        placeId &&
        dayItems.some((item) => item.googlePlaceId === placeId)
      )
        return;
      if (dayItems.length >= 20) throw new Error('PLACE_LIMIT');
      if ((ownPlace || googlePlace) && !action) {
        const visit = {
          ...(googlePlace
            ? {
                ...googleVisitFields(googlePlace.id, search),
                type: 'PLACE' as const,
                durationMinutes: null,
              }
            : ownPlace!.visit),
          id: Crypto.randomUUID(),
          dayId: day,
          sortOrder: dayItems.length + 1,
          memo: null,
          timeSlot: null,
        };
        usePlannerStore.getState().patch(key, (previous) => ({
          ...previous,
          status: 'draft',
          dayId: day,
          draft: {
            ...previous.draft,
            itinerary: [...previous.draft.itinerary, visit],
          },
        }));
        if (quick) {
          const number = session.draft.days.find(
            (item) => item.id === day,
          )!.dayNumber;
          setNotice(
            interpolate(c.addFeedback, {
              place: googlePlace?.title || ownPlace!.visit.title,
              day: tp('dayLabel', number),
            }),
          );
        }
      } else if (action) {
        usePlannerStore
          .getState()
          .patch(key, (previous) => ({ ...previous, dayId: day }));
      }
      setTargetOpen(false);
      setDetailsOpen(false);
      setSelected(null);
      setSelectedGoogle(null);
      if (quick && !action) return;
      const destination = {
        pathname: '/trips/[id]',
        params: {
          id: trip,
          ...(action === 'manual'
            ? { manual: Crypto.randomUUID() }
            : action === 'maps'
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
      adding.current = false;
      setBusy(false);
    }
  }
  function chooseTarget(
    action: 'manual' | 'maps' | null,
    ownPlace = selected,
    googlePlace = selectedGoogle,
  ) {
    if (!root && params.tripId && entryDay) {
      void add({
        trip: params.tripId,
        day: entryDay.id,
        action,
        ownPlace,
        googlePlace,
        quick: true,
      });
      return;
    }
    setSelected(ownPlace);
    setSelectedGoogle(googlePlace);
    setManual(action);
    setTargetOpen(true);
    setError(null);
  }
  function replaceInput(value: string) {
    setInput(value);
    setInputSeed(value);
    setInputKey((previous) => previous + 1);
  }
  function submitSearch(value: string) {
    const query = normalizedSearch(value).slice(0, 100);
    setMapsOpenFailed(false);
    if (query === search && source === 'google' && query.length >= 2) {
      if (!google.isFetching && (!live || google.isError))
        void google.refetch();
    } else setSearch(query);
    if (source === 'google' && query.length >= 2 && query.length <= 100)
      setRecent((previous) =>
        [query, ...previous.filter((term) => term !== query)].slice(0, 5),
      );
  }
  async function openGoogleMaps() {
    const text = input.trim() || search;
    const query =
      city && !text.toLocaleLowerCase().includes(city.toLocaleLowerCase())
        ? [text, city].filter(Boolean).join(' ')
        : text;
    if (!query) return;
    setMapsOpenFailed(false);
    try {
      await Linking.openURL(
        'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(query),
      );
    } catch {
      setMapsOpenFailed(true);
    }
  }
  const externalSearch = (
    <PlannerButton
      compact
      label={c.openMaps}
      icon="open-outline"
      disabled={!input.trim() && !search && !entry?.trip.city}
      onPress={() => void openGoogleMaps()}
    />
  );
  const dayItems =
    entryDay && entry
      ? entry.itinerary.filter((item) => item.dayId === entryDay.id)
      : [];
  const addedIds = new Set(
    dayItems.flatMap((item) =>
      item.googlePlaceId ? [item.googlePlaceId] : [],
    ),
  );
  return (
    <PlannerScreen
      title={tp(root ? 'places' : 'addSchedule')}
      root={root}
      testID="planner-place-search"
      contentStyle={{
        backgroundColor: color.surface,
        gap: transitSpace[2],
        paddingTop: transitSpace[2],
      }}
      footer={
        <View style={plannerUi.row}>
          <View style={plannerUi.flex}>
            <DesignButton
              size="compact"
              disabled={busy}
              label={tp('manual')}
              onPress={() => chooseTarget('manual')}
              icon={(tint) => (
                <Ionicons
                  name="create-outline"
                  size={numberToken('primitive.dimension.icon')}
                  color={tint}
                />
              )}
            />
          </View>
          <View style={plannerUi.flex}>
            <DesignButton
              size="compact"
              disabled={busy}
              label={c.link}
              accessibilityLabel={tp('mapsImport')}
              onPress={() => chooseTarget('maps')}
              icon={(tint) => (
                <Ionicons
                  name="link-outline"
                  size={numberToken('primitive.dimension.icon')}
                  color={tint}
                />
              )}
            />
          </View>
        </View>
      }
    >
      <PlaceSearchControls
        defaultInput={inputSeed}
        inputKey={inputKey}
        hasInput={Boolean(input)}
        onInput={(value) => {
          setInput(value);
          setMapsOpenFailed(false);
          if (source === 'own') setSearch(value.trim());
          else if (live && !value.trim()) setSearch('');
        }}
        onSearch={(submitted) => submitSearch(submitted ?? input)}
        itinerary={itinerary}
        onClear={() => {
          replaceInput('');
          setSearch('');
        }}
        searchDisabled={
          source === 'google' &&
          (input.trim().length < 2 ||
            input.trim().length > 100 ||
            (live && !validLiveQuery))
        }
        member={member}
        source={source}
        onSource={(next) => {
          setSource(next);
          setMapsOpenFailed(false);
          if (next === 'own') setSearch(input.trim());
        }}
      />
      {!member ? (
        <>
          {externalSearch}
          {!input.trim() && !search && !entry?.trip.city ? (
            <PlannerText role="support" muted>
              {c.guestMapsPrompt}
            </PlannerText>
          ) : null}
        </>
      ) : null}
      {notice ? (
        <View accessibilityLiveRegion="polite">
          <PlannerNotice>
            {notice} · {c.addedButUnsaved}
          </PlannerNotice>
        </View>
      ) : null}
      {!targetOpen && error ? <PlannerNotice copy={error} warning /> : null}
      {mapsOpenFailed ? (
        <PlannerNotice warning>{c.openMapsFailed}</PlannerNotice>
      ) : null}
      {source === 'google' ? (
        <PlaceCategoryChips value={category} onChange={setCategory} />
      ) : null}
      {source === 'google' ? (
        google.fetchStatus === 'paused' ? (
          <PlannerNotice warning>{c.searchOffline}</PlannerNotice>
        ) : pendingLiveQuery || google.isFetching ? (
          <PlannerLoading />
        ) : google.error && (!live || validLiveQuery) ? (
          <>
            <PlannerNotice warning>{c.searchFailed}</PlannerNotice>
            <View style={plannerUi.row}>
              <PlannerButton
                compact
                copy="retry"
                onPress={() => void google.refetch()}
              />
              {externalSearch}
            </View>
          </>
        ) : google.data && (!live || validLiveQuery) ? (
          <>
            <GooglePlaceAttribution />
            <PlaceSearchResults count={google.data.length}>
              {!google.data.length ? (
                <View style={plannerUi.gap}>
                  <PlannerText role="support" muted>
                    {c.searchEmpty}
                  </PlannerText>
                  {externalSearch}
                </View>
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
                    onAdd={() => chooseTarget(null, null, place)}
                    added={Boolean(!root && addedIds.has(place.id))}
                    busy={busy}
                    attribution={
                      place.attributions.length > 0 ? (
                        <GooglePlaceAttribution
                          attributions={place.attributions}
                        />
                      ) : undefined
                    }
                  />
                ))
              )}
            </PlaceSearchResults>
          </>
        ) : (
          <View style={plannerUi.gap}>
            <PlannerText role="support" muted>
              {input.trim().length === 1 ? c.searchMin : tp('googleSearchHint')}
            </PlannerText>
            {recent.length ? (
              <View style={plannerUi.gap}>
                <PlannerText role="labelSmall" muted>
                  {c.recent}
                </PlannerText>
                <View style={plannerUi.row}>
                  {recent.map((term) => (
                    <DesignButton
                      key={term}
                      label={term}
                      size="chip"
                      onPress={() => {
                        replaceInput(term);
                        submitSearch(term);
                      }}
                    />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        )
      ) : places.isLoading ? (
        <PlannerLoading />
      ) : places.error ? (
        <>
          <PlannerNotice copy="queryFailed" warning />
          <PlannerButton copy="retry" onPress={() => void places.refetch()} />
        </>
      ) : (
        <PlaceSearchResults count={places.data?.length ?? 0} saved={!search}>
          {!places.data?.length ? (
            <View style={plannerUi.gap}>
              <PlannerEmpty
                copy={search ? 'noPlaces' : 'emptyOwnPlaces'}
                icon="location-outline"
              />
              <PlannerText role="support" muted>
                {search
                  ? c.noMatches
                  : tp(member ? 'ownPlacesCopy' : 'guestSearchCopy')}
              </PlannerText>
            </View>
          ) : (
            <SavedPlaceGroups
              key={search}
              places={places.data}
              onOpen={(item) => {
                setDetailsOpen(true);
                setSelectedGoogle(null);
                setSelected(item);
              }}
              onAdd={(item) => chooseTarget(null, item, null)}
            />
          )}
        </PlaceSearchResults>
      )}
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
            onPress={() => setDayId(snapshot?.days[0]?.id || '')}
          />
        ) : null}
        {trips.isLoading ? (
          <PlannerLoading />
        ) : trips.error ? (
          <>
            <PlannerNotice copy="loadFailed" warning />
            <PlannerButton copy="retry" onPress={() => void trips.refetch()} />
          </>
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
              compact
              primary={day.id === dayId}
              onPress={() => setDayId(day.id)}
            />
          ))}
        </View>
        {!dayId && chosenDayId && snapshot ? (
          <PlannerNotice warning>{c.chooseDayAgain}</PlannerNotice>
        ) : null}
        {workspace.error && !storedSession ? (
          <>
            <PlannerNotice copy="loadFailed" warning />
            <PlannerButton
              copy="retry"
              onPress={() => void workspace.refetch()}
            />
          </>
        ) : null}
        {error ? <PlannerNotice copy={error} warning /> : null}
        <PlannerButton
          copy={manual ? 'continue' : 'addPlace'}
          compact
          primary
          disabled={!snapshot || !dayId}
          loading={busy}
          onPress={() => void add()}
        />
      </ActionSheet>
    </PlannerScreen>
  );
}

export default function PlaceSearchScreen({ root = true }: { root?: boolean }) {
  const hydrated = useWebHydrated();
  const authReady = useAuthReady((state) => state.ready);
  const owner = useTripStore((state) => state.currentUser?.id);
  const generation = usePlannerStore((state) => state.generation);
  // Web의 아이콘 글꼴 등록 순서와 무관하게 첫 서버/클라이언트 본문을 맞춘다.
  if (!authReady || !hydrated)
    return (
      <PlannerScreen
        title={tp(root ? 'places' : 'addSchedule')}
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
