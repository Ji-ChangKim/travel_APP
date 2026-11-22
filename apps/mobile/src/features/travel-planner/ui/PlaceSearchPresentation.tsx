import { useContext, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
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
import { tp } from '@/features/localization/plannerCopy';
import { AppFontsReady } from '@/components/ui/AppFontProvider';
import { appFontFamily } from '@/components/ui/appFontFamily';
import DesignButton from '@/components/ui/DesignButton';
import { PlannerText } from './PlannerUi';
import copy from './placeSearchLayoutCopy.json';

export function PlaceSearchControls({
  input,
  onInput,
  onSearch,
  onClear,
  searchDisabled,
  member,
  source,
  onSource,
}: {
  input: string;
  onInput: (value: string) => void;
  onSearch: () => void;
  onClear: () => void;
  searchDisabled: boolean;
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
      <View
        style={[
          s.searchField,
          {
            backgroundColor: color.muted,
            borderColor: focused ? color.focus : color.muted,
          },
        ]}
      >
        <DesignButton
          label=""
          accessibilityLabel={tp('search')}
          size="icon"
          variant="quiet"
          disabled={searchDisabled}
          onPress={onSearch}
          icon={(foreground) => (
            <Ionicons
              name="search-outline"
              size={numberToken('primitive.dimension.iconLarge')}
              color={foreground}
            />
          )}
        />
        <TextInput
          accessibilityLabel={tp('places')}
          value={input}
          onChangeText={onInput}
          placeholder={tp('searchHint')}
          placeholderTextColor={color.secondary}
          returnKeyType="search"
          autoCapitalize="none"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => {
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
        <DesignButton
          label=""
          accessibilityLabel={copy[language].clearSearch}
          size="icon"
          variant="quiet"
          disabled={!input}
          onPress={onClear}
          icon={(foreground) => (
            <Ionicons
              name="close-outline"
              size={numberToken('primitive.dimension.iconLarge')}
              color={foreground}
            />
          )}
        />
      </View>
      <View style={s.sourceChoices}>
        {member ? (
          <DesignButton
            label={copy[language].googleSource}
            size="chip"
            selected={source === 'google'}
            selectionStyle="fill"
            onPress={() => onSource('google')}
          />
        ) : null}
        <DesignButton
          label={tp('ownPlaces')}
          size="chip"
          selected={source === 'own'}
          selectionStyle="fill"
          onPress={() => onSource('own')}
        />
      </View>
    </View>
  );
}

export function PlaceSearchResults({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const language = useLocale();
  return (
    <View style={s.results}>
      <View accessibilityLiveRegion="polite">
        <PlannerText role="section">
          {interpolate(copy[language].resultCount, {
            count: new Intl.NumberFormat(getLocale()).format(count),
          })}
        </PlannerText>
      </View>
      <View>{children}</View>
    </View>
  );
}

export function PlaceSearchResult({
  title,
  address,
  context,
  onOpen,
  onAdd,
  attribution,
}: {
  title: string;
  address: string;
  context?: string;
  onOpen: () => void;
  onAdd: () => void;
  attribution?: ReactNode;
}) {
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
            largeText && s.stackedDetail,
            {
              backgroundColor: pressed ? color.selected : color.canvas,
              borderColor: focused ? color.focus : color.canvas,
            },
          ]}
        >
          <View style={[s.placeIcon, { backgroundColor: color.selected }]}>
            <Ionicons
              accessible={false}
              name="location-outline"
              size={numberToken('primitive.dimension.iconLarge')}
              color={color.primary}
            />
          </View>
          <View style={s.placeCopy}>
            <PlannerText role="item">{title}</PlannerText>
            <PlannerText role="support" muted>
              {address || tp('noAddress')}
            </PlannerText>
            {context ? (
              <PlannerText role="support" muted>
                {context}
              </PlannerText>
            ) : null}
          </View>
        </Pressable>
        <View style={[s.addAction, largeText && s.stackedAdd]}>
          <DesignButton
            label=""
            accessibilityLabel={tp('addPlace')}
            size="icon"
            onPress={onAdd}
            icon={(foreground) => (
              <Ionicons
                name="add-outline"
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
  controls: { gap: transitSpace[2] },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: transitSpace[1],
    borderWidth: numberToken('primitive.border.selected'),
    borderRadius: transitRadius.control,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: numberToken('component.input.minHeight'),
    paddingVertical: transitSpace[3],
    paddingHorizontal: transitSpace[2],
  },
  sourceChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: transitSpace[2],
  },
  results: { gap: transitSpace[2] },
  result: {
    paddingVertical: transitSpace[4],
    gap: transitSpace[3],
    borderBottomWidth: numberToken('primitive.border.hairline'),
  },
  resultActions: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[2],
  },
  stackedActions: { flexDirection: 'column' },
  detailAction: {
    flex: 1,
    minWidth: 0,
    minHeight: numberToken('component.button.minTarget'),
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: transitSpace[3],
    borderWidth: numberToken('primitive.border.selected'),
    borderRadius: transitRadius.control,
  },
  stackedDetail: { flex: 0, alignSelf: 'stretch' },
  placeIcon: {
    width: numberToken('component.button.minTarget'),
    minHeight: numberToken('component.button.minTarget'),
    borderRadius: transitRadius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeCopy: { flex: 1, minWidth: 0, gap: transitSpace[1] },
  addAction: { alignSelf: 'flex-start' },
  stackedAdd: { alignSelf: 'flex-end' },
});
