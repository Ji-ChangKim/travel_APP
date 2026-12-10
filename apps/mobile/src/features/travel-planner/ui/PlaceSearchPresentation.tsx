import { useContext, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitRadius,
  transitSpace,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useAppAccessibility } from '@/features/accessibility/appAccessibility';
import { useLocale, getLocale } from '@/features/localization/localeState';
import { interpolate } from '@/features/localization/localeModel';
import { tp, type PlannerCopyKey } from '@/features/localization/plannerCopy';
import {
  placeSearchCategories,
  type PlaceSearchCategory,
} from '../manager/googlePlaceDisplay';
import { AppFontsReady } from '@/components/ui/AppFontProvider';
import { appFontFamily } from '@/components/ui/appFontFamily';
import DesignButton from '@/components/ui/DesignButton';
import { PlannerText } from './PlannerUi';
import copy from './placeSearchLayoutCopy.json';

export function PlaceSearchControls({
  defaultInput,
  inputKey,
  hasInput,
  onInput,
  onSearch,
  onClear,
  searchDisabled,
  itinerary,
  member,
  source,
  onSource,
}: {
  defaultInput: string;
  inputKey: number;
  hasInput: boolean;
  onInput: (value: string) => void;
  onSearch: (submitted?: string) => void;
  onClear: () => void;
  searchDisabled: boolean;
  itinerary?: string;
  member: boolean;
  source: 'google' | 'own';
  onSource: (source: 'google' | 'own') => void;
}) {
  const language = useLocale();
  const { color } = useTransitTheme();
  const { fontScale } = useAppAccessibility();
  const fontsReady = useContext(AppFontsReady);
  const [focused, setFocused] = useState(false);
  const textScale = Platform.OS === 'web' ? fontScale : 1;
  return (
    <View style={s.controls}>
      {itinerary ? (
        <View style={s.itinerary}>
          <View style={s.routeRail} accessible={false}>
            <View style={[s.routeDot, { borderColor: color.link }]} />
            <View style={[s.routeLine, { backgroundColor: color.border }]} />
          </View>
          <View style={s.itineraryLabel}>
            <PlannerText role="label">{itinerary}</PlannerText>
          </View>
        </View>
      ) : null}
      <View
        style={[
          s.searchField,
          {
            backgroundColor: color.surface,
            borderColor: focused ? color.focus : color.control,
          },
        ]}
      >
        <View accessible={false} style={s.fieldAction}>
          <Ionicons
            name="search-outline"
            size={numberToken('primitive.dimension.iconLarge')}
            color={color.link}
          />
        </View>
        <TextInput
          key={inputKey}
          accessibilityLabel={tp('places')}
          defaultValue={defaultInput}
          onChangeText={onInput}
          placeholder={tp('searchHint')}
          placeholderTextColor={color.secondary}
          returnKeyType="search"
          autoCapitalize="none"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={(event) => {
            const submitted = event?.nativeEvent?.text;
            if (typeof submitted === 'string') {
              const trimmedLength = submitted.trim().length;
              if (
                source !== 'google' ||
                (trimmedLength >= 2 && trimmedLength <= 100)
              )
                onSearch(submitted);
              return;
            }
            if (!searchDisabled) onSearch();
          }}
          style={[
            s.input,
            {
              color: color.text,
              fontSize: transitType.body.fontSize * textScale,
              lineHeight: transitType.body.lineHeight * textScale,
            },
            fontsReady && {
              fontFamily: appFontFamily(
                'TripPrintRegular',
                Platform.OS,
                language,
              ),
            },
          ]}
        />
        {hasInput ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy[language].clearSearch}
            style={s.fieldAction}
            onPress={onClear}
          >
            <Ionicons
              name="close-circle"
              size={numberToken('primitive.dimension.icon')}
              color={color.secondary}
            />
          </Pressable>
        ) : null}
        <DesignButton
          label={tp('search')}
          size="compact"
          variant="quiet"
          disabled={searchDisabled}
          onPress={() => onSearch()}
        />
      </View>
      {member ? (
        <View style={[s.sourceChoices, { borderColor: color.border }]}>
          <DesignButton
            label={copy[language].googleSource}
            size="chip"
            selected={source === 'google'}
            selectionStyle="fill"
            onPress={() => onSource('google')}
          />
          <DesignButton
            label={tp('ownPlaces')}
            size="chip"
            selected={source === 'own'}
            selectionStyle="fill"
            onPress={() => onSource('own')}
          />
        </View>
      ) : null}
    </View>
  );
}

const categoryCopy = {
  '': 'categoryAll',
  cafe: 'categoryCafe',
  restaurant: 'categoryRestaurant',
  tourist_attraction: 'categoryAttraction',
} as const satisfies Record<PlaceSearchCategory | '', PlannerCopyKey>;

// Figma 08의 전체·카페·맛집·볼거리 칩. 고르면 같은 검색어로 해당 종류만 다시 찾는다.
export function PlaceCategoryChips({
  value,
  onChange,
}: {
  value: PlaceSearchCategory | '';
  onChange: (value: PlaceSearchCategory | '') => void;
}) {
  useLocale();
  return (
    <ScrollView
      horizontal
      style={s.categoryRow}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.categories}
      testID="place-category-chips"
    >
      {(['', ...placeSearchCategories] as const).map((item) => (
        <DesignButton
          key={item || 'all'}
          size="chip"
          selectionStyle="fill"
          label={tp(categoryCopy[item])}
          selected={item === value}
          onPress={() => onChange(item)}
        />
      ))}
    </ScrollView>
  );
}

export function PlaceSearchResults({
  count,
  children,
  saved = false,
}: {
  count: number;
  children: ReactNode;
  saved?: boolean;
}) {
  const language = useLocale();
  return (
    <View style={s.results}>
      <View accessibilityLiveRegion="polite">
        <PlannerText role="labelSmall" muted>
          {interpolate(
            saved ? copy[language].savedCount : copy[language].resultCount,
            {
              count: new Intl.NumberFormat(getLocale()).format(count),
            },
          )}
        </PlannerText>
      </View>
      <View>{children}</View>
    </View>
  );
}

export function PlaceSearchResult({
  title,
  address,
  onOpen,
  onAdd,
  added = false,
  busy = false,
  attribution,
}: {
  title: string;
  address: string;
  onOpen: () => void;
  onAdd: () => void;
  added?: boolean;
  busy?: boolean;
  attribution?: ReactNode;
}) {
  const locale = useLocale();
  const { color } = useTransitTheme();
  const { largeText } = useAppAccessibility();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.result, { borderColor: color.border }]}>
      <View style={[s.resultActions, largeText && s.stackedActions]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tp('detail')}
          accessibilityHint={title}
          onPress={onOpen}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={({ pressed }) => [
            s.detailAction,
            largeText ? s.stackedDetail : s.fillDetail,
            {
              backgroundColor: pressed ? color.selected : color.surface,
              borderColor: focused ? color.focus : color.surface,
            },
          ]}
        >
          <View style={s.placeIcon}>
            <Ionicons
              accessible={false}
              name="location"
              size={numberToken('primitive.dimension.icon')}
              color={color.link}
            />
          </View>
          <View style={s.placeCopy}>
            <PlannerText role="item">{title}</PlannerText>
            <PlannerText role="support" muted>
              {address || tp('noAddress')}
            </PlannerText>
          </View>
        </Pressable>
        <View style={[s.addAction, largeText && s.stackedAdd]}>
          <DesignButton
            label=""
            accessibilityLabel={added ? copy[locale].added : tp('addPlace')}
            disabled={busy || added}
            size="icon"
            variant="quiet"
            onPress={onAdd}
            icon={(foreground) => (
              <Ionicons
                name={added ? 'checkmark-outline' : 'add-outline'}
                size={numberToken('primitive.dimension.iconLarge')}
                color={foreground}
              />
            )}
          />
        </View>
      </View>
      {attribution ? <View>{attribution}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  controls: { gap: transitSpace[1] },
  itinerary: {
    flexDirection: 'row',
    gap: transitSpace[2],
    alignItems: 'stretch',
  },
  itineraryLabel: { flex: 1, minWidth: 0, paddingBottom: transitSpace[3] },
  routeRail: {
    width: numberToken('component.button.minTarget'),
    alignItems: 'center',
  },
  routeDot: {
    width: transitSpace[3],
    height: transitSpace[3],
    borderWidth: numberToken('primitive.border.selected'),
    borderRadius: transitRadius.pill,
    marginTop: transitSpace[1],
  },
  routeLine: {
    flex: 1,
    width: numberToken('primitive.border.selected'),
    marginTop: transitSpace[1],
  },
  fieldAction: {
    minWidth: numberToken('component.button.minTarget'),
    minHeight: numberToken('component.button.minTarget'),
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: transitRadius.control,
  },
  // 가로 스크롤이 웹에서 세로로 늘어나지 않게 내용 높이로 고정한다.
  categoryRow: { flexGrow: 0 },
  categories: { gap: transitSpace[2] },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: numberToken('primitive.border.selected'),
    borderRadius: transitRadius.control,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: numberToken('component.input.minHeight'),
    paddingVertical: transitSpace[3],
    paddingRight: transitSpace[2],
  },
  sourceChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: transitSpace[2],
    paddingTop: transitSpace[2],
    paddingBottom: transitSpace[1],
    borderBottomWidth: numberToken('primitive.border.hairline'),
  },
  results: { gap: transitSpace[2] },
  result: {
    paddingVertical: transitSpace[2],
    gap: transitSpace[1],
    borderBottomWidth: numberToken('primitive.border.hairline'),
  },
  resultActions: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
  },
  stackedActions: { flexDirection: 'column' },
  detailAction: {
    minWidth: 0,
    minHeight: numberToken('component.button.minTarget'),
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
    borderWidth: numberToken('primitive.border.selected'),
    borderRadius: transitRadius.control,
  },
  fillDetail: { flex: 1 },
  stackedDetail: { alignSelf: 'stretch' },
  placeIcon: {
    width: numberToken('primitive.dimension.iconLarge'),
    paddingTop: transitSpace[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeCopy: { flex: 1, minWidth: 0, gap: transitSpace[1] },
  addAction: { alignSelf: 'flex-start' },
  stackedAdd: { alignSelf: 'flex-end' },
});
