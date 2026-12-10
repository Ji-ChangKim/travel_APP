import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import {
  colorToken,
  numberToken,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import copy from './accountEntryCopy.json';

const methods = ['kakao', 'naver', 'facebook', 'apple'] as const;
type Method = (typeof methods)[number];
const size = numberToken('component.accountEntry.providerSize');
function Mark({ provider }: { provider: Method }) {
  if (provider === 'naver')
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" accessible={false}>
        <Path fill="white" d="M2 3h6.2l7.5 10.8V3H22v18h-6.2L8.3 10.2V21H2z" />
      </Svg>
    );
  if (provider === 'kakao')
    return (
      <Ionicons
        name="chatbubble"
        color={colorToken('component.accountEntry.kakaoInk')}
        size={25}
      />
    );
  return (
    <FontAwesome
      name={provider === 'apple' ? 'apple' : 'facebook-square'}
      color="white"
      size={25}
    />
  );
}
export default function AccountProviderRow({
  available,
  busy,
  operation,
  onSelect,
}: {
  available: Partial<Record<Method, boolean>> | undefined;
  busy: boolean;
  operation: string | null;
  onSelect: (method: Method) => void;
}) {
  const c = copy[useLocale()];
  const { color } = useTransitTheme();
  return (
    <View style={s.row} testID="account-social-row">
      {methods.map((method) => {
        const enabled = Boolean(available?.[method]);
        return (
          <Pressable
            key={method}
            testID={'account-social-' + method}
            accessibilityRole="button"
            accessibilityLabel={c[method]}
            accessibilityState={{
              disabled: !enabled || busy,
              busy: operation === method,
            }}
            disabled={!enabled || busy}
            onPress={() => onSelect(method)}
            style={({ pressed }) => [
              s.button,
              {
                backgroundColor: colorToken('component.accountEntry.' + method),
                opacity: !enabled ? 0.44 : pressed ? 0.75 : 1,
              },
            ]}
          >
            {operation === method ? (
              <ActivityIndicator color={color.onPrimary} />
            ) : (
              <Mark provider={method} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    alignSelf: 'stretch',
  },
  button: {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
