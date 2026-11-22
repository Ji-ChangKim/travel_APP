import { useAppAccessibility } from '@/features/accessibility/appAccessibility';
import { useLocale } from '@/features/localization/localeState';
import { Children, createContext, useContext, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { colors, typography } from '@/constants/theme';
import { AppFontsReady } from './AppFontProvider';
import { appFontFamily } from './appFontFamily';
import { keepKoreanWords } from './koreanLineBreak';
import { useTransitTheme } from '@/constants/transitTheme';

const TextAncestor = createContext(false);
type Props = TextProps & { variant?: 'body' | 'navigation' | 'caption' };

// 스타일이 없는 본문에도 공통 글자색과 행간을 적용한다.
export default function AppText(props: Props) {
  const language = useLocale();
  // 중첩 글자는 부모의 크기를 상속해 로고와 강조 문구가 줄어들지 않게 한다.
  return (
    <TextView
      accessibilityLanguage={language}
      {...props}
      nested={useContext(TextAncestor)}
      fontsReady={useContext(AppFontsReady)}
    />
  );
}

// 텍스트 자식에게 상속 여부만 전달한다.
function TextView({
  nested,
  fontsReady,
  style,
  variant = 'body',
  children,
  ...props
}: Props & { nested: boolean; fontsReady: boolean }) {
  const language = useLocale();
  const { fontScale } = useAppAccessibility();
  const { color } = useTransitTheme();
  // 큰 글자는 보존하고 작은 안내와 중첩 날짜에도 최소 크기를 적용한다.
  return (
    <TextAncestor.Provider value>
      <NativeText
        lineBreakStrategyIOS="hangul-word"
        {...androidReadableText(children, props.accessibilityLabel)}
        {...props}
        style={[
          !nested && s.body,
          !nested && { color: color.text },
          !nested &&
            Platform.OS === 'web' &&
            language === 'ko' &&
            webKoreanWords,
          style,
          nested &&
            StyleSheet.flatten(style)?.fontSize !== undefined && {
              fontSize:
                textSize(style, variant) *
                (Platform.OS === 'web' ? fontScale : 1),
              lineHeight:
                textLineHeight(style, variant) *
                (Platform.OS === 'web' ? fontScale : 1),
            },
          !nested && {
            fontSize: textSize(style, variant),
            lineHeight: textLineHeight(style, variant),
          },
          !nested &&
            fontsReady && {
              fontFamily: appFontFamily(textFont(style), Platform.OS, language),
            },
          !nested &&
            Platform.OS === 'web' && {
              fontSize: textSize(style, variant) * fontScale,
              lineHeight: textLineHeight(style, variant) * fontScale,
            },
        ]}
      >
        {Platform.OS === 'android' ? androidChildren(children) : children}
      </NativeText>
    </TextAncestor.Provider>
  );
}

// 웹은 표준 속성으로 한글 단어를 유지하고, 너무 긴 단어만 칸 안에서 나눈다.
const webKoreanWords = {
  wordBreak: 'keep-all',
  overflowWrap: 'anywhere',
} as unknown as TextStyle;

// Android 글자에만 줄바꿈 방지 문자를 넣는다. 중첩 글자는 각자 처리한다.
function androidChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    return typeof child === 'string' ? keepKoreanWords(child) : child;
  });
}

// 화면 낭독기는 줄바꿈 방지 문자가 없는 원문을 읽게 한다.
function androidReadableText(children: ReactNode, label?: string) {
  if (Platform.OS !== 'android' || label !== undefined) return {};
  const parts = Children.toArray(children);
  return parts.every(
    (part) => typeof part === 'string' || typeof part === 'number',
  )
    ? { accessibilityLabel: parts.join('') }
    : {};
}

// 별도 행간이 없는 큰 글자도 위아래가 잘리지 않게 한다.
function textLineHeight(
  style: TextProps['style'],
  variant: Props['variant'],
): number {
  // 작은 글자도 행간을 확보해 줄이 겹치지 않게 한다.
  return Math.max(
    StyleSheet.flatten(style)?.lineHeight ??
      Math.max(
        textSize(style, variant) >= 16 ? typography.bodyMedium.lineHeight : 20,
        Math.ceil(textSize(style, variant) * 1.4),
      ),
    variant === 'caption'
      ? 18
      : variant === 'navigation'
        ? typography.navigation.lineHeight
        : typography.meta.lineHeight,
  );
}

// 날짜·장소 같은 보조 정보는 13px까지 작게 쓰고 그보다 작게는 쓰지 않는다.
function textSize(
  style: TextProps['style'],
  variant: Props['variant'],
): number {
  // 화면별 큰 글자 크기를 유지하고 작게 지정한 글자만 올린다.
  return Math.max(
    StyleSheet.flatten(style)?.fontSize ?? typography.bodyMedium.size,
    variant === 'caption'
      ? 12
      : variant === 'navigation'
        ? typography.navigation.size
        : typography.meta.size,
  );
}

// 등록된 실제 글꼴 파일에 맞춰 본문과 강조 굵기를 구분한다.
function textFont(style: TextProps['style']): string {
  // 숫자 굵기와 bold 표기를 모두 같은 강조 글꼴에 연결한다.
  return (
    StyleSheet.flatten(style)?.fontFamily ||
    (Number(StyleSheet.flatten(style)?.fontWeight) >= 700 ||
    StyleSheet.flatten(style)?.fontWeight === 'bold'
      ? 'TripPrintBold'
      : Number(StyleSheet.flatten(style)?.fontWeight) >= 600
        ? 'TripPrintSemibold'
        : 'TripPrintRegular')
  );
}

const s = StyleSheet.create({
  body: {
    color: colors.text,
    fontSize: typography.bodyMedium.size,
    lineHeight: typography.bodyMedium.lineHeight,
    fontWeight: '400',
  },
});
