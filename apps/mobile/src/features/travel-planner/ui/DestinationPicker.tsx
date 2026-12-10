import { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Text from '@/components/ui/AppText';
import ScreenTitle from '@/components/navigation/ScreenTitle';
import Modal from '@/components/ui/AppModal';
import { transitSpace, transitType } from '@/constants/transitTheme';

export type Destination = {
  country: string;
  city: string;
  timezone: string;
  aliases?: string[];
  selected?: boolean;
};

export type DestinationPickerPalette = {
  surface: string;
  text: string;
  muted: string;
  outline: string;
  primary: string;
  selected: string;
};

export type DestinationPickerProps = {
  visible: boolean;
  title: string;
  placeholder: string;
  emptyLabel: string;
  closeLabel: string;
  destinations: Destination[];
  onClose: () => void;
  onSelect: (item: Destination) => void;
  palette: DestinationPickerPalette;
};

type IndexedDestination = {
  item: Destination;
  searchableText: string;
};

// 입력값을 덮어쓰지 않고 매칭 단계에서만 NFC·대소문자 정규화를 적용합니다.
function normalizeForMatch(value: string): string {
  const normalized =
    typeof value.normalize === 'function' ? value.normalize('NFC') : value;
  return normalized.toLowerCase().trim();
}

function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeForMatch(query);
  if (normalized.length === 0) {
    return [];
  }
  return normalized.split(/\s+/).filter((term) => term.length > 0);
}

function buildSearchableText(item: Destination): string {
  const fields = [item.country, item.city, ...(item.aliases ?? [])];
  return fields
    .map((field) => normalizeForMatch(field))
    .filter((field) => field.length > 0)
    .join(' ');
}

function formatDestinationLabel(item: Destination): string {
  return `${item.country} - ${item.city}`;
}

type DestinationPickerSheetProps = Omit<DestinationPickerProps, 'visible'>;

function DestinationPickerSheet({
  title,
  placeholder,
  emptyLabel,
  closeLabel,
  destinations,
  onClose,
  onSelect,
  palette,
}: DestinationPickerSheetProps) {
  const [query, setQuery] = useState('');
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const indexedDestinations = useMemo<IndexedDestination[]>(
    () =>
      destinations.map((item) => ({
        item,
        searchableText: buildSearchableText(item),
      })),
    [destinations],
  );

  const filteredDestinations = useMemo(() => {
    const terms = tokenizeSearchQuery(query);
    if (terms.length === 0) {
      return destinations;
    }
    return indexedDestinations
      .filter((entry) =>
        terms.every((term) => entry.searchableText.includes(term)),
      )
      .map((entry) => entry.item);
  }, [destinations, indexedDestinations, query]);

  const sheetHeight = Math.min(
    480,
    Math.max(280, Math.round(windowHeight * 0.66)),
  );

  const renderItem = ({ item }: { item: Destination }) => {
    const label = formatDestinationLabel(item);
    const isSelected = Boolean(item.selected);

    return (
      <Pressable
        testID="destination-row"
        onPress={() => onSelect(item)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isSelected }}
        style={({ pressed }) => [
          styles.row,
          {
            borderBottomColor: palette.outline,
            backgroundColor: isSelected ? palette.selected : palette.surface,
            opacity: pressed ? 0.78 : 1,
          },
        ]}
      >
        <View style={styles.rowContent}>
          <Text
            style={[
              styles.rowLabel,
              {
                color: isSelected ? palette.primary : palette.text,
                fontWeight: isSelected ? '600' : '400',
              },
            ]}
          >
            {label}
          </Text>
          {isSelected ? (
            <View
              style={[
                styles.selectedIndicator,
                { backgroundColor: palette.primary },
              ]}
              accessible={false}
            />
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessible={false}
          focusable={false}
          tabIndex={-1}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.outline,
              height: sheetHeight,
              paddingBottom: Math.max(transitSpace[4], insets.bottom),
            },
          ]}
          accessibilityViewIsModal
        >
          <View
            style={[
              styles.stickyHeader,
              { borderBottomColor: palette.outline },
            ]}
          >
            <View style={styles.titleRow}>
              <ScreenTitle grow>{title}</ScreenTitle>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                style={({ pressed }) => [
                  styles.closeButton,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Text style={[styles.closeLabel, { color: palette.primary }]}>
                  {closeLabel}
                </Text>
              </Pressable>
            </View>
            {/* 한글 IME 조합 깨짐을 막기 위해 value 바인딩 없는 비제어 입력으로 유지합니다. */}
            <TextInput
              testID="destination-search"
              onChangeText={setQuery}
              placeholder={placeholder}
              placeholderTextColor={palette.muted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="never"
              accessibilityLabel={placeholder}
              style={[
                styles.searchInput,
                {
                  color: palette.text,
                  borderColor: palette.outline,
                  backgroundColor: palette.surface,
                },
              ]}
            />
          </View>

          <FlatList
            data={filteredDestinations}
            renderItem={renderItem}
            keyExtractor={(item) =>
              JSON.stringify([item.country, item.city, item.timezone])
            }
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={
              filteredDestinations.length === 0
                ? styles.emptyContainer
                : styles.listContent
            }
            ListEmptyComponent={
              <Text
                style={[styles.emptyLabel, { color: palette.muted }]}
                accessibilityLiveRegion="polite"
              >
                {emptyLabel}
              </Text>
            }
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function DestinationPicker({
  visible,
  ...sheetProps
}: DestinationPickerProps) {
  return (
    <Modal
      visible={visible}
      transparent
      native
      accessibilityLabel={sheetProps.title}
      animationType="slide"
      onRequestClose={sheetProps.onClose}
    >
      {/* 모달을 열 때마다 내부 시트를 새로 마운트해 검색 상태와 비제어 입력을 초기화합니다. */}
      {visible ? <DestinationPickerSheet {...sheetProps} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    width: '100%',
    maxHeight: '90%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  stickyHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  closeLabel: {
    fontSize: transitType.support.fontSize,
    fontWeight: '600',
  },
  searchInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: transitType.support.fontSize,
  },
  listContent: {
    paddingBottom: Platform.OS === 'ios' ? 20 : 16,
  },
  emptyContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  emptyLabel: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  row: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    fontSize: transitType.support.fontSize,
    lineHeight: 21,
  },
  selectedIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
