import { Pressable, StyleSheet } from 'react-native';

export default function MapPreviewAction({
  onExpand,
  accessibilityLabel,
}: {
  onExpand?: () => void;
  accessibilityLabel: string;
}) {
  return onExpand ? (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID="itinerary-map-expand"
      onPress={onExpand}
      style={StyleSheet.absoluteFill}
    />
  ) : null;
}
