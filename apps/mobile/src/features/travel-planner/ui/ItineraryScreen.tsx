import { useTripStore } from '@/stores/useTripStore';
import { useLocale } from '@/features/localization/localeState';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import {
  travelReviewBasis,
  type DayConditions,
  type TravelLeg,
  type WorkspaceSchedule,
} from '@wherego/domain';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  useScheduleExitGuard,
  completeFormExit,
} from '@/features/workspace/schedule/ui/scheduleExitGuard';
import { tp } from '@/features/localization/plannerCopy';
import { usePlanner } from '../manager/usePlanner';
import { usePlannerStore } from '../manager/plannerStore';
import {
  applyPeriod,
  moveVisit,
  normalizeVisits,
  orderVisits,
  periodRemovesInput,
} from '../model/plannerDraft';
import {
  DayConditionsSheet,
  ManualPlaceSheet,
  PeriodSheet,
  RegionSheet,
  VisitSheet,
  type DayConditionsValues,
  type ManualPlaceValues,
  type PeriodValues,
  type VisitValues,
} from './PlannerSheets';
import {
  PlannerButton,
  PlannerCard,
  PlannerEmpty,
  PlannerInput,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import { PlannerJourneyMap, PlannerMapSummary } from './PlannerJourneyMap';
import MapsImportSheet from './MapsImportSheet';
import { useGooglePlaceDisplay } from '../manager/googlePlaceDisplay';
import GooglePlaceAttribution from './GooglePlaceAttribution';
import PlaceDetailsSheet from './PlaceDetailsSheet';
import {
  TransitReviewSheet,
  type TransitReviewValues,
} from './TransitReviewSheet';

const emptyConditions: DayConditionsValues = {
  departure: '',
  departureTime: '',
  returnPlace: '',
  returnTime: '',
  oneWay: false,
  walkSegmentLimitMinutes: '',
  walkDayLimitMinutes: '',
  memo: '',
};
const emptyPlace: ManualPlaceValues = {
  title: '',
  address: '',
  latitude: '',
  longitude: '',
};

function ItineraryPanel({ map: initialMap = false }: { map?: boolean }) {
  const language = useLocale();
  const cache = useQueryClient();
  const [map, setMap] = useState(initialMap);
  const params = useLocalSearchParams<{
    id: string;
    manual?: string;
    importPlace?: string;
    visitId?: string;
    detailIntent?: string;
  }>();
  const tripId = typeof params.id === 'string' ? params.id : '';
  const planner = usePlanner(tripId);
  const { session, editable, patch, dirty } = planner;
  const generation = usePlannerStore((state) => state.generation);
  const router = useRouter();
  const [sheet, setSheet] = useState<
    | 'manual'
    | 'visit'
    | 'details'
    | 'location'
    | 'conditions'
    | 'period'
    | 'region'
    | 'basics'
    | 'transit'
    | 'maps-import'
    | null
  >(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [shorten, setShorten] = useState<PeriodValues | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [reloadOpen, setReloadOpen] = useState(false);
  const [segment, setSegment] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [error, setError] = useState<
    'placeLimit' | 'validation' | 'loadFailed' | null
  >(null);
  const manualOpened = useRef('');
  const mapsOpened = useRef('');
  const detailOpened = useRef('');
  const [closedDetailIntent, setClosedDetailIntent] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (!map || Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      setMap(false);
      return true;
    });
    return () => listener.remove();
  }, [map]);
  const clearDraft = useCallback(
    () => usePlannerStore.getState().remove(planner.key),
    [planner.key],
  );
  useScheduleExitGuard(
    session
      ? {
          kind: 'trip',
          id: tripId,
          values: {
            snapshot: session.draft,
            _authUnsaved: dirty ? 'true' : 'false',
            _saveUnknown: session.pending ? 'true' : 'false',
            _draftRevision: session.baseline?.trip.version || 0,
          },
        }
      : null,
    session?.status === 'saving',
    clearDraft,
    planner.save,
  );
  useEffect(() => {
    if (params.manual && editable && manualOpened.current !== params.manual) {
      manualOpened.current = params.manual;
      setSheet('manual');
    }
  }, [params.manual, editable]);
  useEffect(() => {
    if (
      params.importPlace &&
      editable &&
      mapsOpened.current !== params.importPlace
    ) {
      mapsOpened.current = params.importPlace;
      setSheet('maps-import');
    }
  }, [params.importPlace, editable]);
  useEffect(() => {
    const visitId = params.visitId;
    const intent = params.detailIntent;
    if (!visitId || !intent || !session || detailOpened.current === intent)
      return;
    const visit = session.draft.itinerary.find((item) => item.id === visitId);
    if (!visit) return;
    detailOpened.current = intent;
    planner.selectDay(visit.dayId);
    planner.selectVisit(visit.id);
  }, [params.visitId, params.detailIntent, session, planner]);
  const rawVisits = session
    ? orderVisits(
        session.draft.itinerary,
        session.dayId || session.draft.days[0]?.id || '',
      )
    : [];
  const googleDisplay = useGooglePlaceDisplay(rawVisits);
  if (!session)
    return (
      <PlannerScreen
        title={tp(map ? 'map' : 'editor')}
        testID="planner-itinerary"
      >
        {planner.query.error ? (
          <>
            <PlannerNotice copy="tripMissing" warning />
            <PlannerButton
              copy="retry"
              onPress={() => void planner.query.refetch()}
            />
          </>
        ) : (
          <PlannerLoading />
        )}
      </PlannerScreen>
    );
  const snapshot = session.draft;
  const day =
    snapshot.days.find((item) => item.id === session.dayId) ||
    snapshot.days[0]!;
  const visits = orderVisits(snapshot.itinerary, day.id);
  const shownVisits = googleDisplay.visits;
  const selected = snapshot.itinerary.find(
    (item) => item.id === session.selectedVisitId,
  );
  const selectedDisplay =
    shownVisits.find((item) => item.id === selected?.id) || selected;
  const selectedGoogle = googleDisplay.places.find(
    (place) => place?.id === selected?.googlePlaceId,
  );
  const guest = planner.user?.authProvider === 'guest';
  const period: PeriodValues = {
    startDate: snapshot.trip.startDate,
    endDate: snapshot.trip.endDate,
    dateMode: snapshot.trip.dateMode || 'fixed',
    dayCount: snapshot.days.length,
  };

  function editableSession() {
    const state = usePlannerStore.getState();
    const current = state.sessions[planner.key];
    if (
      !editable ||
      useTripStore.getState().currentUser?.id !== planner.owner ||
      state.generation !== generation ||
      !state.restorationReady ||
      state.restoringOwner !== planner.owner ||
      state.restoreFailed ||
      !current ||
      current.pending ||
      current.status === 'saving' ||
      current.draft.myRole !== 'owner' ||
      current.draft.trip.status === 'ARCHIVED' ||
      (!guest && !onlineManager.isOnline())
    )
      throw new Error('TARGET_NOT_WRITABLE');
    return current;
  }
  function addPlace(value: ManualPlaceValues) {
    const current = editableSession();
    if (!current.draft.days.some((item) => item.id === day.id))
      throw new Error('DAY_NOT_FOUND');
    const count = orderVisits(current.draft.itinerary, day.id).length;
    if (count >= 20) {
      setError('placeLimit');
      throw new Error('PLACE_LIMIT');
    }
    const visit: WorkspaceSchedule = {
      id: Crypto.randomUUID(),
      dayId: day.id,
      title: value.title.trim(),
      address: value.address.trim(),
      type: 'PLACE',
      sortOrder: count + 1,
      timeSlot: null,
      memo: null,
      durationMinutes: null,
      location:
        value.latitude.trim() && value.longitude.trim()
          ? {
              latitude: Number(value.latitude),
              longitude: Number(value.longitude),
            }
          : null,
    };
    patch((previous) => ({
      ...previous,
      itinerary: [...previous.itinerary, visit],
    }));
  }
  function editVisit(value: VisitValues) {
    const current = editableSession();
    const visit = current.draft.itinerary.find(
      (item) => item.id === selected?.id,
    );
    if (!visit || !current.draft.days.some((item) => item.id === value.dayId))
      throw new Error('VISIT_NOT_FOUND');
    if (
      value.dayId !== visit.dayId &&
      orderVisits(current.draft.itinerary, value.dayId).length >= 20
    ) {
      setError('placeLimit');
      throw new Error('PLACE_LIMIT');
    }
    patch((previous) => ({
      ...previous,
      itinerary: normalizeVisits(
        previous.itinerary.map((item) =>
          item.id === visit.id
            ? {
                ...item,
                title: value.title,
                dayId: value.dayId,
                sortOrder: value.dayId === visit.dayId ? item.sortOrder : 10000,
                memo: value.memo || null,
                timeSlot: value.timeSlot || null,
                durationMinutes: value.durationMinutes.trim()
                  ? Number(value.durationMinutes)
                  : null,
              }
            : item,
        ),
      ),
    }));
    if (value.dayId !== visit.dayId) planner.selectDay(value.dayId);
  }
  function correctPlace(value: ManualPlaceValues) {
    const current = editableSession();
    const visit = current.draft.itinerary.find(
      (item) => item.id === selected?.id,
    );
    if (!visit || visit.googlePlaceId) throw new Error('PLACE_NOT_CORRECTABLE');
    patch((previous) => ({
      ...previous,
      itinerary: previous.itinerary.map((item) =>
        item.id === visit.id
          ? {
              ...item,
              title: value.title,
              address: value.address,
              location:
                value.latitude && value.longitude
                  ? {
                      latitude: Number(value.latitude),
                      longitude: Number(value.longitude),
                    }
                  : null,
            }
          : item,
      ),
    }));
  }
  function changePeriod(value: PeriodValues) {
    if (periodRemovesInput(snapshot, value.dayCount)) setShorten(value);
    else patch((previous) => applyPeriod(previous, value, Crypto.randomUUID));
  }
  function saveConditions(value: DayConditionsValues) {
    const conditions: DayConditions = {
      ...value,
      walkSegmentLimitMinutes: value.walkSegmentLimitMinutes.trim()
        ? Number(value.walkSegmentLimitMinutes)
        : null,
      walkDayLimitMinutes: value.walkDayLimitMinutes.trim()
        ? Number(value.walkDayLimitMinutes)
        : null,
    };
    patch((previous) => ({
      ...previous,
      days: previous.days.map((item) =>
        item.id === day.id ? { ...item, conditions } : item,
      ),
    }));
  }
  const conditions: DayConditionsValues = day.conditions
    ? {
        ...day.conditions,
        walkSegmentLimitMinutes:
          day.conditions.walkSegmentLimitMinutes?.toString() ?? '',
        walkDayLimitMinutes:
          day.conditions.walkDayLimitMinutes?.toString() ?? '',
      }
    : emptyConditions;
  function switchView() {
    setMap((previous) => !previous);
  }
  const from = snapshot.itinerary.find((item) => item.id === segment?.from);
  const to = snapshot.itinerary.find((item) => item.id === segment?.to);
  const leg = snapshot.travelLegs?.find(
    (item) =>
      item.fromScheduleId === segment?.from &&
      item.toScheduleId === segment?.to &&
      item.dayId === day.id,
  );
  const review = leg?.review;
  const transitInitial: TransitReviewValues = {
    mode: leg?.mode === 'WALK' ? 'WALK' : 'TRANSIT',
    sourceUrl: review?.sourceUrl || '',
    sourceLabel: review?.sourceLabel || '',
    travelMinutes: review?.travelMinutes?.toString() ?? '',
    walkingMinutes: review?.walkingMinutes?.toString() ?? '',
    waitingMinutes: review?.waitingMinutes?.toString() ?? '',
    transferMinutes: review?.transferMinutes?.toString() ?? '',
    departureTime: review?.departureTime || '',
    arrivalTime: review?.arrivalTime || '',
    arrivalDayOffset: review?.arrivalDayOffset?.toString() ?? '',
    checked: review?.status === 'sourceChecked',
    memo: review?.memo || '',
  };
  function saveTransit(value: TransitReviewValues) {
    if (!from || !to) return;
    const minutes = (text: string) => (text.trim() ? Number(text) : null);
    patch((previous) => {
      const nextLeg: TravelLeg = {
        dayId: day.id,
        fromScheduleId: from.id,
        toScheduleId: to.id,
        mode: value.mode,
      };
      nextLeg.review = {
        status: value.checked
          ? day.tripDate
            ? 'sourceChecked'
            : 'needsRecheck'
          : 'unchecked',
        sourceUrl: value.sourceUrl,
        sourceLabel: value.sourceLabel,
        travelMinutes: minutes(value.travelMinutes),
        walkingMinutes: minutes(value.walkingMinutes),
        waitingMinutes: minutes(value.waitingMinutes),
        transferMinutes: minutes(value.transferMinutes),
        departureTime: value.departureTime,
        arrivalTime: value.arrivalTime,
        arrivalDayOffset: minutes(value.arrivalDayOffset),
        checkedAt: value.checked ? new Date().toISOString() : null,
        forDate: day.tripDate,
        basis: travelReviewBasis(previous, nextLeg),
        memo: value.memo,
      };
      return {
        ...previous,
        travelLegs: [
          ...(previous.travelLegs || []).filter(
            (item) =>
              !(
                item.dayId === nextLeg.dayId &&
                item.fromScheduleId === nextLeg.fromScheduleId &&
                item.toScheduleId === nextLeg.toScheduleId
              ),
          ),
          nextLeg,
        ],
      };
    });
  }

  const feedback = (
    <>
      {!editable && session.status !== 'saving' ? (
        <PlannerNotice
          copy={session.pending ? 'savePendingCopy' : 'readOnlyTrip'}
        />
      ) : null}
      {error ? <PlannerNotice copy={error} warning /> : null}
      {['failed', 'unknown'].includes(session.status) ? (
        <PlannerNotice
          copy={guest ? 'localSaveRecovery' : 'cloudSaveRecovery'}
          warning
        />
      ) : null}
      {session.status === 'conflict' ? (
        <>
          <PlannerNotice copy="conflictCopy" warning />
          <PlannerButton copy="reload" onPress={() => setReloadOpen(true)} />
        </>
      ) : null}
    </>
  );
  return (
    <PlannerScreen
      title={tp(map ? 'map' : 'editor')}
      testID="planner-itinerary"
      onBack={map ? () => setMap(false) : undefined}
      canvas={
        map ? (
          <PlannerJourneyMap
            visits={shownVisits}
            selectedId={session.selectedVisitId}
            onSelect={(id) => {
              planner.selectVisit(id);
              setSheet('details');
            }}
            onSearch={() =>
              router.push({
                pathname: '/planner/places',
                params: { tripId, dayId: day.id },
              })
            }
          />
        ) : undefined
      }
      footer={
        <PlannerButton
          copy={
            session.status === 'unknown'
              ? 'checkSave'
              : guest
                ? 'saveLocal'
                : 'saveCloud'
          }
          icon="save-outline"
          primary
          disabled={
            session.status === 'saving' ||
            (!dirty && session.status === 'saved') ||
            session.status === 'conflict'
          }
          loading={session.status === 'saving'}
          onPress={() => {
            void planner.save().then((saved) => {
              if (saved) setShowResult(true);
            });
          }}
        />
      }
    >
      {map ? (
        <>
          <PlannerMapSummary
            title={snapshot.trip.title}
            days={snapshot.days}
            day={day}
            visits={shownVisits}
            selectedId={session.selectedVisitId}
            onDay={planner.selectDay}
            onList={switchView}
            onDetail={(id) => {
              planner.selectVisit(id);
              setSheet('details');
            }}
          />
          {feedback}
          {googleDisplay.failed ? (
            <PlannerNotice copy="googleDisplayUnavailable" warning />
          ) : null}
          {googleDisplay.places.length ? (
            <GooglePlaceAttribution
              attributions={googleDisplay.places.flatMap(
                (place) => place?.attributions || [],
              )}
            />
          ) : null}
        </>
      ) : (
        <>
          <PlannerText role="title">{snapshot.trip.title}</PlannerText>
          <PlannerText role="support" muted>
            {tp(dirty ? 'draft' : guest ? 'savedLocal' : 'savedCloud')}
          </PlannerText>
          <View style={plannerUi.row}>
            <PlannerButton
              copy={map ? 'days' : 'map'}
              icon={map ? 'list-outline' : 'map-outline'}
              onPress={switchView}
            />
            <PlannerButton
              copy="editBasics"
              quiet
              disabled={!editable}
              onPress={() => setSheet('basics')}
            />
          </View>
          <View style={plannerUi.row}>
            {snapshot.days.map((item) => (
              <PlannerButton
                key={item.id}
                label={tp('dayLabel', item.dayNumber)}
                primary={item.id === day.id}
                onPress={() => planner.selectDay(item.id)}
              />
            ))}
          </View>
          {feedback}
          <PlannerButton
            copy="conditions"
            icon="options-outline"
            disabled={!editable}
            onPress={() => setSheet('conditions')}
          />
          {day.conditions ? (
            <PlannerCard>
              <PlannerText role="section">{tp('conditions')}</PlannerText>
              <PlannerText role="support">
                {tp('departure')}: {day.conditions.departure || tp('notSet')} ·{' '}
                {day.conditions.departureTime || tp('notSet')}
              </PlannerText>
              <PlannerText role="support">
                {tp('return')}:{' '}
                {day.conditions.oneWay
                  ? tp('oneWay')
                  : `${day.conditions.returnPlace || tp('notSet')} · ${day.conditions.returnTime || tp('notSet')}`}
              </PlannerText>
              {day.conditions.memo ? (
                <PlannerText role="support">{day.conditions.memo}</PlannerText>
              ) : null}
            </PlannerCard>
          ) : null}
          {!visits.length ? (
            <PlannerEmpty copy="emptyDay" icon="location-outline" />
          ) : (
            shownVisits.map((visit, index) => (
              <View key={visit.id} style={plannerUi.gap}>
                <PlannerCard>
                  <PlannerText role="labelSmall">
                    {index + 1}
                    {visit.timeSlot ? ` · ${visit.timeSlot}` : ''}
                  </PlannerText>
                  <PlannerText role="item">{visit.title}</PlannerText>
                  <PlannerText role="support" muted>
                    {visit.address || tp('noAddress')}
                  </PlannerText>
                  <PlannerText role="support" muted>
                    {tp('stay')} ·{' '}
                    {visit.durationMinutes == null
                      ? tp('notSet')
                      : tp('minutes', visit.durationMinutes)}
                  </PlannerText>
                  {visit.memo ? (
                    <PlannerText role="support">{visit.memo}</PlannerText>
                  ) : null}
                  <PlannerButton
                    copy="detail"
                    quiet
                    onPress={() => {
                      planner.selectVisit(visit.id);
                      setSheet('details');
                    }}
                  />
                  {editable ? (
                    <View style={plannerUi.row}>
                      <PlannerButton
                        copy="moveUp"
                        disabled={index === 0}
                        onPress={() =>
                          patch((previous) => moveVisit(previous, visit.id, -1))
                        }
                      />
                      <PlannerButton
                        copy="moveDown"
                        disabled={index === visits.length - 1}
                        onPress={() =>
                          patch((previous) => moveVisit(previous, visit.id, 1))
                        }
                      />
                      <PlannerButton
                        copy="removeVisit"
                        danger
                        onPress={() => setRemoveId(visit.id)}
                      />
                    </View>
                  ) : null}
                </PlannerCard>
                {visits[index + 1]
                  ? (() => {
                      const next = visits[index + 1]!;
                      const savedLeg = snapshot.travelLegs?.find(
                        (item) =>
                          item.dayId === day.id &&
                          item.fromScheduleId === visit.id &&
                          item.toScheduleId === next.id,
                      );
                      const savedReview = savedLeg?.review;
                      return (
                        <PlannerCard>
                          <PlannerText role="labelSmall">
                            {visit.title} → {next.title}
                          </PlannerText>
                          <PlannerText role="support">
                            {tp(
                              savedReview?.status === 'sourceChecked'
                                ? 'sourceChecked'
                                : savedReview?.status === 'needsRecheck'
                                  ? 'needsRecheck'
                                  : 'sourceUnchecked',
                            )}
                          </PlannerText>
                          <PlannerText role="support" muted>
                            {tp('travelMinutes')}:{' '}
                            {savedReview?.travelMinutes == null
                              ? tp('notSet')
                              : tp('minutes', savedReview.travelMinutes)}
                          </PlannerText>
                          {savedReview?.sourceLabel ? (
                            <PlannerText role="support">
                              {savedReview.sourceLabel}
                            </PlannerText>
                          ) : null}
                          {editable ? (
                            <PlannerButton
                              copy="transit"
                              quiet
                              onPress={() =>
                                setSegment({ from: visit.id, to: next.id })
                              }
                            />
                          ) : null}
                        </PlannerCard>
                      );
                    })()
                  : null}
              </View>
            ))
          )}
          {visits.length > 1 ? (
            <PlannerNotice copy="unverified" warning />
          ) : null}
          {googleDisplay.loading ? <PlannerLoading /> : null}
          {googleDisplay.failed ? (
            <PlannerNotice copy="googleDisplayUnavailable" warning />
          ) : null}
          {googleDisplay.places.length ? (
            <GooglePlaceAttribution
              attributions={googleDisplay.places.flatMap(
                (place) => place?.attributions || [],
              )}
            />
          ) : null}
          {!day.tripDate && visits.length > 1 ? (
            <PlannerNotice copy="reviewNeedsDate" />
          ) : null}
          {editable ? (
            <>
              <PlannerButton
                copy="manual"
                icon="create-outline"
                onPress={() => setSheet('manual')}
              />
              <PlannerButton
                copy="places"
                onPress={() =>
                  router.push({
                    pathname: '/planner/places',
                    params: { tripId, dayId: day.id },
                  })
                }
              />
            </>
          ) : null}
        </>
      )}
      <ManualPlaceSheet
        visible={sheet === 'manual' && editable}
        initial={emptyPlace}
        onClose={() => setSheet(null)}
        onConfirm={addPlace}
      />
      <ManualPlaceSheet
        visible={
          sheet === 'location' &&
          Boolean(selected) &&
          !selected?.googlePlaceId &&
          editable
        }
        initial={{
          title: selected?.title || '',
          address: selected?.address || '',
          latitude: selected?.location?.latitude.toString() ?? '',
          longitude: selected?.location?.longitude.toString() ?? '',
        }}
        onClose={() => setSheet('details')}
        onConfirm={correctPlace}
      />
      <MapsImportSheet
        visible={sheet === 'maps-import'}
        owner={planner.owner}
        onClose={() => setSheet(null)}
        onConfirm={addPlace}
      />
      <VisitSheet
        visible={sheet === 'visit' && Boolean(selected) && editable}
        days={snapshot.days}
        initial={{
          title: selected?.title || '',
          memo: selected?.memo || '',
          timeSlot: selected?.timeSlot || '',
          durationMinutes: selected?.durationMinutes?.toString() ?? '',
          dayId: selected?.dayId || day.id,
        }}
        onClose={() => setSheet('details')}
        onConfirm={editVisit}
      />
      <DayConditionsSheet
        visible={sheet === 'conditions'}
        initial={conditions}
        onClose={() => setSheet(null)}
        onConfirm={saveConditions}
      />
      <PeriodSheet
        visible={sheet === 'period'}
        initial={period}
        onClose={() => setSheet(null)}
        onConfirm={changePeriod}
      />
      <RegionSheet
        visible={sheet === 'region'}
        initial={{
          country: snapshot.trip.country,
          city: snapshot.trip.city,
          timezone: snapshot.trip.timezone,
        }}
        onClose={() => setSheet(null)}
        onConfirm={(value) =>
          patch((previous) => ({
            ...previous,
            trip: { ...previous.trip, ...value },
          }))
        }
      />
      <ActionSheet
        visible={sheet === 'basics'}
        title={tp('editBasics')}
        onClose={() => setSheet(null)}
      >
        <PlannerInput
          label={tp('title')}
          value={snapshot.trip.title}
          onChangeText={(title) =>
            patch((previous) => ({
              ...previous,
              trip: { ...previous.trip, title },
            }))
          }
        />
        <PlannerButton
          copy="region"
          disabled={snapshot.itinerary.length > 0}
          onPress={() => setSheet('region')}
        />
        <PlannerButton copy="dates" onPress={() => setSheet('period')} />
        <PlannerNotice copy="draftHelp" />
      </ActionSheet>
      <TransitReviewSheet
        visible={Boolean(segment && from && to && editable)}
        initial={transitInitial}
        fromTitle={from?.title || ''}
        toTitle={to?.title || ''}
        onClose={() => setSegment(null)}
        onConfirm={saveTransit}
      />
      <PlaceDetailsSheet
        visible={
          Boolean(selected) &&
          (sheet === 'details' ||
            (!sheet &&
              Boolean(params.detailIntent) &&
              params.detailIntent !== closedDetailIntent &&
              selected?.id === params.visitId))
        }
        place={
          selectedDisplay && selected
            ? {
                id: selected.id,
                title: selectedDisplay.title,
                address: selectedDisplay.address,
                location: selectedDisplay.location,
                googlePlaceId: selected.googlePlaceId,
                source: selected.googlePlaceId
                  ? selectedGoogle
                    ? 'google-live'
                    : 'google-linked'
                  : 'user',
                attributions: selectedGoogle?.attributions,
                userLabel: selected.googlePlaceId ? selected.title : undefined,
              }
            : null
        }
        onClose={() => {
          setClosedDetailIntent(params.detailIntent || null);
          setSheet(null);
        }}
        onEditVisit={editable ? () => setSheet('visit') : undefined}
        onCorrect={
          editable && selected && !selected.googlePlaceId
            ? () => setSheet('location')
            : undefined
        }
        loading={Boolean(selected?.googlePlaceId) && googleDisplay.loading}
        failed={
          Boolean(selected?.googlePlaceId) &&
          !selectedGoogle &&
          googleDisplay.failed
        }
        onRetry={
          selected?.googlePlaceId && !guest
            ? () =>
                cache.refetchQueries(
                  {
                    queryKey: [
                      'planner-google-display',
                      planner.owner,
                      language,
                      selected.googlePlaceId,
                    ],
                    exact: true,
                  },
                  { throwOnError: true },
                )
            : undefined
        }
      />
      <ConfirmDialog
        visible={Boolean(removeId)}
        title={tp('removeVisit')}
        description={tp('removeVisitCopy')}
        onClose={() => setRemoveId(null)}
        actions={[
          { label: tp('cancel'), onPress: () => setRemoveId(null) },
          {
            label: tp('removeVisit'),
            variant: 'danger',
            onPress: () => {
              patch((previous) => ({
                ...previous,
                itinerary: normalizeVisits(
                  previous.itinerary.filter((item) => item.id !== removeId),
                ),
              }));
              setRemoveId(null);
            },
          },
        ]}
      />
      <ConfirmDialog
        visible={Boolean(shorten)}
        title={tp('periodShorten')}
        description={tp('periodShortenCopy')}
        onClose={() => setShorten(null)}
        actions={[
          { label: tp('cancel'), onPress: () => setShorten(null) },
          {
            label: tp('discard'),
            variant: 'danger',
            onPress: () => {
              if (shorten)
                patch((previous) =>
                  applyPeriod(previous, shorten, Crypto.randomUUID),
                );
              setShorten(null);
            },
          },
        ]}
      />
      <ConfirmDialog
        visible={reloadOpen}
        title={tp('reload')}
        description={tp('leaveCopy')}
        onClose={() => setReloadOpen(false)}
        actions={[
          { label: tp('keepEditing'), onPress: () => setReloadOpen(false) },
          {
            label: tp('reload'),
            onPress: () => {
              setReloadOpen(false);
              void planner.reload();
            },
          },
        ]}
      />
      <ConfirmDialog
        visible={showResult}
        title={tp(guest ? 'savedLocal' : 'savedCloud')}
        description={tp('savedCopy')}
        onClose={() => setShowResult(false)}
        actions={[
          { label: tp('keepEditing'), onPress: () => setShowResult(false) },
          {
            label: tp('trips'),
            variant: 'primary',
            onPress: () => {
              setShowResult(false);
              completeFormExit(() => router.replace('/(tabs)'));
            },
          },
        ]}
      />
    </PlannerScreen>
  );
}

export default function ItineraryScreen({ map = false }: { map?: boolean }) {
  const owner = useTripStore((state) => state.currentUser?.id);
  const generation = usePlannerStore((state) => state.generation);
  return <ItineraryPanel key={`${owner || 'none'}:${generation}`} map={map} />;
}
