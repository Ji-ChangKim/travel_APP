import { useState } from 'react';
import { Linking, View } from 'react-native';
import type { PlannerGooglePlace } from '../model/googlePlace';
import {
  PlannerButton,
  PlannerNotice,
  PlannerText,
  plannerUi,
} from './PlannerUi';

export default function GooglePlaceAttribution({
  attributions = [],
}: {
  attributions?: PlannerGooglePlace['attributions'];
}) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={plannerUi.gap}>
      <PlannerText role="support" muted>
        Google Maps
      </PlannerText>
      {attributions.map((source, index) => (
        <PlannerButton
          key={`${source.provider}:${index}`}
          label={source.provider}
          quiet
          onPress={() => {
            void Linking.openURL(source.providerUri)
              .then(() => setFailed(false))
              .catch(() => setFailed(true));
          }}
        />
      ))}
      {failed ? <PlannerNotice copy="loadFailed" warning /> : null}
    </View>
  );
}
