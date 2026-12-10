import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  numberToken,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import { getLocale, useLocale } from '@/features/localization/localeState';
import { interpolate } from '@/features/localization/localeModel';
import type { OwnedPlace } from '../manager/plannerRepository';
import { PlaceSearchResult } from './PlaceSearchPresentation';
import { PlannerText } from './PlannerUi';
import copy from './placeSearchLayoutCopy.json';

const previewCount = 2;
type GroupProps = {
  places: OwnedPlace[];
  onOpen: (place: OwnedPlace) => void;
  onAdd: (place: OwnedPlace) => void;
};

export default function SavedPlaceGroups({
  places,
  onOpen,
  onAdd,
}: GroupProps) {
  const groups = new Map<string, OwnedPlace[]>();
  for (const place of places) {
    // 같은 이름의 도시라도 나라가 다르면 별도 그룹으로 표시한다.
    const key = JSON.stringify([place.country, place.city]);
    const group = groups.get(key);
    if (group) group.push(place);
    else groups.set(key, [place]);
  }
  return (
    <View style={s.groups}>
      {Array.from(groups, ([key, items]) => (
        <CityGroup key={key} places={items} onOpen={onOpen} onAdd={onAdd} />
      ))}
    </View>
  );
}

function CityGroup({ places, onOpen, onAdd }: GroupProps) {
  const [expanded, setExpanded] = useState(false);
  const { color } = useTransitTheme();
  const c = copy[useLocale()];
  const { country, city } = places[0]!;
  const heading = city || country;
  const rows = expanded || !heading ? places : places.slice(0, previewCount);
  const toggleLabel = expanded
    ? c.less
    : interpolate(c.more, {
        count: new Intl.NumberFormat(getLocale()).format(places.length),
      });
  return (
    <View>
      {heading ? (
        <View style={s.heading}>
          <Ionicons
            name="map-outline"
            accessible={false}
            size={numberToken('primitive.dimension.icon')}
            color={color.text}
          />
          <PlannerText role="section">{heading}</PlannerText>
          {city && country ? (
            <PlannerText role="support" muted>
              {country}
            </PlannerText>
          ) : null}
        </View>
      ) : null}
      {rows.map((place) => (
        <PlaceSearchResult
          key={`${place.tripId}:${place.visit.id}`}
          title={place.visit.title}
          address={place.visit.address}
          onOpen={() => onOpen(place)}
          onAdd={() => onAdd(place)}
        />
      ))}
      {heading && places.length > previewCount ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toggleLabel}
          accessibilityHint={heading}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          style={({ pressed }) => [
            s.toggle,
            { backgroundColor: pressed ? color.selected : color.surface },
          ]}
        >
          <PlannerText role="labelSmall">{toggleLabel}</PlannerText>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            accessible={false}
            size={numberToken('primitive.dimension.iconSmall')}
            color={color.secondary}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  groups: { gap: transitSpace[5] },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: transitSpace[2],
    paddingVertical: transitSpace[2],
  },
  toggle: {
    minHeight: numberToken('component.button.minTarget'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: transitSpace[2],
    paddingLeft: transitSpace[8],
    paddingRight: transitSpace[3],
  },
});
