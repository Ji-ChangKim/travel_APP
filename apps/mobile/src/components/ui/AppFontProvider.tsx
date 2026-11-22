import { useLocale } from '@/features/localization/localeState';
import { createContext, type ReactNode } from 'react';
import { useFonts } from 'expo-font';

export const AppFontsReady = createContext(false);

// 언어 전환 시 화면이 깜박이지 않도록 한·영·일 글꼴을 함께 준비한다.
export default function AppFontProvider({ children }: { children: ReactNode }) {
  useLocale();
  // 현행 디자인의 Pretendard 400·700을 등록한다. 일본어 누락 글자는 OS 글꼴로 보완한다.
  return (
    <FontView
      state={useFonts({
        TripPrintRegular: require('../../../assets/fonts/pretendard/pretendard-regular.otf'),
        TripPrintSemibold: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintBold: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintRegularEN: require('../../../assets/fonts/pretendard/pretendard-regular.otf'),
        TripPrintSemiboldEN: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintBoldEN: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintRegularJP: require('../../../assets/fonts/pretendard/pretendard-regular.otf'),
        TripPrintSemiboldJP: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintBoldJP: require('../../../assets/fonts/pretendard/pretendard-bold.otf'),
        TripPrintLogo: require('../../../assets/brand/tripprint-v1/fonts/Poppins-Bold.ttf'),
        GoogleSignInMedium: require('../../../assets/fonts/google-sign-in/google-sans-medium.ttf'),
        GoogleSignInKorean: require('../../../assets/fonts/google-sign-in/noto-sans-kr-medium.ttf'),
        GoogleSignInJapanese: require('../../../assets/fonts/google-sign-in/noto-sans-jp-medium.ttf'),
      })}
    >
      {children}
    </FontView>
  );
}

// 글꼴 조회 중에도 시스템 글꼴로 첫 화면을 즉시 표시하고 로드 후 교체한다.
function FontView({
  state: [ready, error],
  children,
}: {
  state: ReturnType<typeof useFonts>;
  children: ReactNode;
}) {
  useLocale();
  return (
    <AppFontsReady.Provider value={Boolean(ready && !error)}>
      {children}
    </AppFontsReady.Provider>
  );
}
