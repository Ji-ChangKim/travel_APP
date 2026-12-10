import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
  type TextInputProps,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AppText from '@/components/ui/AppText';
import DesignButton from '@/components/ui/DesignButton';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import HomeHeader from '@/components/navigation/HomeHeader';
import { useTripStore } from '@/stores/useTripStore';
import { useNavigationLayout } from '@/components/navigation/navigationLayout';
import { hasGlobalNavigation } from '@/components/navigation/navigationPolicy';
import { returnToScreen } from '@/components/navigation/navigationModel';
import { requestScheduleExit } from '@/features/workspace/schedule/ui/scheduleExitGuard';
import { useLocale } from '@/features/localization/localeState';
import { tp, type PlannerCopyKey } from '@/features/localization/plannerCopy';
import {
  numberToken,
  transitRadius,
  transitType,
  useTransitTheme,
} from '@/constants/transitTheme';

export function PlannerText({
  children,
  role = 'body',
  muted = false,
  align = 'left',
}: {
  children: ReactNode;
  role?: keyof typeof transitType;
  muted?: boolean;
  align?: 'left' | 'center' | 'right';
}) {
  const { color } = useTransitTheme();
  const type = transitType[role];
  return (
    <AppText
      variant={role === 'caption' ? 'caption' : 'body'}
      accessibilityRole={
        ['display', 'title', 'section'].includes(role) ? 'header' : undefined
      }
      style={{
        fontSize: type.fontSize,
        lineHeight: type.lineHeight,
        fontWeight: type.fontWeight === 700 ? '700' : '400',
        color: muted ? color.secondary : color.text,
        textAlign: align,
      }}
    >
      {children}
    </AppText>
  );
}

export function PlannerButton({
  copy,
  label,
  onPress,
  icon,
  primary = false,
  danger = false,
  quiet = false,
  compact = false,
  disabled,
  loading,
}: {
  copy?: PlannerCopyKey;
  label?: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  primary?: boolean;
  danger?: boolean;
  quiet?: boolean;
  compact?: boolean;
  disabled?: boolean;
  loading?: boolean;
}) {
  useLocale();
  return (
    <DesignButton
      label={label ?? (copy ? tp(copy) : '')}
      onPress={onPress}
      variant={
        danger ? 'danger' : primary ? 'primary' : quiet ? 'quiet' : 'secondary'
      }
      size={compact ? 'compact' : undefined}
      disabled={disabled}
      loading={loading}
      icon={
        icon
          ? (color) => (
              <Ionicons name={icon} size={compact ? 18 : 24} color={color} />
            )
          : undefined
      }
    />
  );
}

export function PlannerScreen({
  title,
  root = false,
  brand = false,
  children,
  footer,
  onBack,
  actions,
  testID,
  contentStyle,
  canvas,
  tripOverviewRow,
}: {
  title: string;
  root?: boolean;
  // 홈은 제목 대신 브랜드 로고 헤더를 쓴다.
  brand?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
  actions?: Parameters<typeof ScreenHeader>[0]['actions'];
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  canvas?: ReactNode;
  tripOverviewRow?: ReactNode;
}) {
  useLocale();
  const { color } = useTransitTheme();
  const signedIn = useTripStore((state) => state.currentUser);
  const { width, height, fontScale } = useWindowDimensions();
  const scrollOffsets = useRef({ list: 0, map: 0 });
  const scrollView = useRef<ScrollView>(null);
  const restoringScroll = useRef(false);
  const surfaceKey = canvas ? 'map' : 'list';
  useLayoutEffect(() => {
    const offset = scrollOffsets.current[surfaceKey];
    restoringScroll.current = true;
    let finishFrame = 0;
    const frame = requestAnimationFrame(() => {
      scrollView.current?.scrollTo({ x: 0, y: offset, animated: false });
      finishFrame = requestAnimationFrame(() => {
        restoringScroll.current = false;
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (finishFrame) cancelAnimationFrame(finishFrame);
    };
  }, [surfaceKey]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const measuredNavigationHeight = useNavigationLayout((state) => state.height);
  const navigationHeight = hasGlobalNavigation(pathname)
    ? measuredNavigationHeight ||
      numberToken('component.gnb.minHeight') + 8 + insets.bottom
    : 0;
  const gutter = numberToken(
    width < 360 ? 'layout.compactGutter' : 'layout.regularGutter',
  );
  const dockedCanvas = Boolean(
    canvas &&
    height >= numberToken('component.mapViewport.compactHeight') &&
    fontScale < numberToken('component.mapViewport.stackAtFontScale'),
  );
  return (
    <SafeAreaView
      testID={testID}
      edges={['top', 'left', 'right']}
      style={[s.screen, { backgroundColor: color.canvas }]}
    >
      {brand ? (
        <HomeHeader signedIn={Boolean(signedIn)} ready variant="travel-home" />
      ) : (
        <ScreenHeader
          title={tripOverviewRow ? undefined : title}
          tripOverviewRow={tripOverviewRow}
          onBack={
            root
              ? undefined
              : (onBack ??
                (() =>
                  requestScheduleExit(() => returnToScreen(router, '/(tabs)'))))
          }
          actions={actions}
        />
      )}
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {dockedCanvas ? <View style={s.canvas}>{canvas}</View> : null}
        <ScrollView
          key={surfaceKey}
          ref={scrollView}
          onScroll={(event) => {
            if (!restoringScroll.current)
              scrollOffsets.current[surfaceKey] =
                event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          style={
            dockedCanvas
              ? [
                  s.dockedSummary,
                  {
                    maxHeight:
                      height *
                      numberToken('component.mapViewport.summaryFraction'),
                    backgroundColor: color.surface,
                  },
                ]
              : undefined
          }
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.content,
            {
              paddingHorizontal: gutter,
              paddingBottom: 24 + (footer ? 0 : navigationHeight),
            },
            Boolean(canvas) && s.canvasSummary,
            contentStyle,
          ]}
        >
          {canvas && !dockedCanvas ? (
            <View style={s.stackedCanvas}>{canvas}</View>
          ) : null}
          {children}
        </ScrollView>
        {footer ? (
          <View
            testID="planner-footer"
            style={[
              s.footer,
              {
                backgroundColor: color.canvas,
                borderColor: color.border,
                paddingHorizontal: gutter,
                paddingBottom: Math.max(16, insets.bottom) + navigationHeight,
              },
            ]}
          >
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function PlannerInput({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const { color } = useTransitTheme();
  return (
    <View style={s.field}>
      <PlannerText role="labelSmall">{label}</PlannerText>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="sentences"
        placeholderTextColor={color.secondary}
        {...props}
        style={[
          s.input,
          {
            color: color.text,
            borderColor: error ? color.danger : color.control,
            backgroundColor: color.surface,
          },
          props.multiline && s.multiline,
          props.style,
        ]}
      />
      {error ? <PlannerText role="support">{error}</PlannerText> : null}
    </View>
  );
}

export function PlannerCard({
  children,
  warning = false,
}: {
  children: ReactNode;
  warning?: boolean;
}) {
  const { color } = useTransitTheme();
  return (
    <View
      style={[
        s.card,
        {
          backgroundColor: warning ? color.warningSurface : color.surface,
          borderColor: warning ? color.warning : color.border,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function PlannerNotice({
  copy,
  children,
  warning = false,
}: {
  copy?: PlannerCopyKey;
  children?: ReactNode;
  warning?: boolean;
}) {
  const { color } = useTransitTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        s.notice,
        { backgroundColor: warning ? color.warningSurface : color.infoSurface },
      ]}
    >
      <Ionicons
        accessible={false}
        name={warning ? 'alert-circle-outline' : 'information-circle-outline'}
        size={24}
        color={warning ? color.warning : color.info}
      />
      <View style={s.flex}>
        <PlannerText role="support">{copy ? tp(copy) : children}</PlannerText>
      </View>
    </View>
  );
}

export function PlannerLoading() {
  const { color } = useTransitTheme();
  return (
    <View style={s.empty} accessibilityLiveRegion="polite">
      <ActivityIndicator color={color.primary} />
      <PlannerText muted>{tp('loading')}</PlannerText>
    </View>
  );
}

export function PlannerEmpty({
  copy,
  icon = 'albums-outline',
  action,
}: {
  copy: PlannerCopyKey;
  icon?: keyof typeof Ionicons.glyphMap;
  action?: ReactNode;
}) {
  const { color } = useTransitTheme();
  return (
    <View style={s.empty}>
      <Ionicons
        accessible={false}
        name={icon}
        size={40}
        color={color.primary}
      />
      <PlannerText role="section">{tp(copy)}</PlannerText>
      {action}
    </View>
  );
}

export const plannerUi = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  gap: { gap: 16 },
  flex: { flex: 1, minWidth: 0 },
});
const s = StyleSheet.create({
  screen: { flex: 1 },
  canvas: {
    flex: 1,
    minHeight: numberToken('component.mapViewport.minHeight'),
    overflow: 'hidden',
  },
  stackedCanvas: {
    minHeight: numberToken('component.mapViewport.stackedHeight'),
    alignSelf: 'stretch',
  },
  canvasSummary: {
    paddingTop: 16,
    borderTopLeftRadius: transitRadius.sheet,
    borderTopRightRadius: transitRadius.sheet,
    gap: 16,
  },
  dockedSummary: {
    marginTop: -24,
    borderTopLeftRadius: transitRadius.sheet,
    borderTopRightRadius: transitRadius.sheet,
    overflow: 'hidden',
  },
  content: {
    flexGrow: 1,
    gap: 24,
    paddingTop: 24,
    maxWidth: numberToken('layout.contentMax'),
    width: '100%',
    alignSelf: 'center',
  },
  footer: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    width: '100%',
    maxWidth: numberToken('layout.contentMax'),
    alignSelf: 'center',
  },
  field: { gap: 8 },
  input: {
    minHeight: numberToken('component.input.minHeight'),
    borderWidth: 1,
    borderRadius: transitRadius.control,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: 'TripPrintRegular',
    fontSize: transitType.body.fontSize,
    lineHeight: transitType.body.lineHeight,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  card: {
    borderWidth: 1,
    borderRadius: transitRadius.card,
    padding: 16,
    gap: 12,
  },
  notice: {
    borderRadius: transitRadius.control,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  flex: { flex: 1, minWidth: 0 },
  empty: { paddingVertical: 32, gap: 16, alignItems: 'stretch' },
});
