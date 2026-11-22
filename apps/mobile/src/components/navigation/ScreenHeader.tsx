import { useLocale } from '@/features/localization/localeState';
import { t } from '@/features/localization/translate';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import ScreenTitle from './ScreenTitle';
import HeaderAction from './HeaderAction';
import HeaderActions, { type HeaderActionItem } from './HeaderActions';
import { numberToken, useTransitTheme } from '@/constants/transitTheme';
import { useAppAccessibility } from '@/features/accessibility/appAccessibility';

// 뒤로가기·제목·우측 행동을 화면마다 같은 순서와 규격으로 표시한다.
export default function ScreenHeader({
  title,
  backLabel,
  onBack,
  disabled = false,
  actions,
  inset = true,
  inlineTitle = true,
}: {
  title?: string;
  backLabel?: string;
  onBack?: () => void;
  disabled?: boolean;
  actions?: readonly HeaderActionItem[];
  inset?: boolean;
  inlineTitle?: boolean;
}) {
  useLocale();
  const { largeText } = useAppAccessibility();
  const { width } = useWindowDimensions();
  const { color } = useTransitTheme();
  // 큰 글꼴과 우측 행동이 겹치면 기존 제목 전용 행에서 전체 폭을 사용한다.
  const titleBelow = Boolean(
    onBack && title && (!inlineTitle || largeText || title.length > 24),
  );
  // 글자 확대 여부로 빈 행을 만들지 않고 실제 콘텐츠만 배치한다.
  return (
    <View
      testID="screen-header"
      style={[
        s.header,
        { backgroundColor: color.surface },
        inset && {
          paddingHorizontal: numberToken(
            width < 360 ? 'layout.compactGutter' : 'layout.regularGutter',
          ),
        },
      ]}
    >
      <View testID="screen-header-row" style={s.row}>
        {onBack ? (
          <HeaderAction
            icon="back"
            label={backLabel || t('이전 화면으로 돌아가기')}
            disabled={disabled}
            onPress={onBack}
          />
        ) : title ? (
          <ScreenTitle grow>{title}</ScreenTitle>
        ) : null}
        {onBack && title && !titleBelow ? (
          <ScreenTitle grow>{title}</ScreenTitle>
        ) : null}
        {actions?.length ? (
          <View style={s.right}>
            <HeaderActions actions={actions} disabled={disabled} />
          </View>
        ) : null}
      </View>
      {titleBelow && title ? (
        <View style={s.heading}>
          <ScreenTitle>{title}</ScreenTitle>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    width: '100%',
    maxWidth: numberToken('layout.contentMax'),
    alignSelf: 'center',
  },
  row: {
    minHeight: numberToken('component.header.minHeight'),
    paddingVertical: numberToken('component.header.paddingY'),
    flexDirection: 'row',
    alignItems: 'center',
    gap: numberToken('component.header.actionGap'),
  },
  heading: { paddingTop: 8, paddingBottom: 4 },
  right: {
    marginLeft: 'auto',
    flexShrink: 0,
    justifyContent: 'center',
  },
});
