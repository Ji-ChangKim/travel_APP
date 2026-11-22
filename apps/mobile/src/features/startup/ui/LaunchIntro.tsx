import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { AppAccessibility } from '../../accessibility/appAccessibility';
import { nativeFrameReady } from '../model/launchSession';
import { useTransitTheme } from '@/constants/transitTheme';
import Text from '@/components/ui/AppText';

// 실제 첫 이미지가 준비되면 인증·저장소 점검으로 이어간다. 장식 대기 시간을 추가하지 않는다.
export default function LaunchIntro({
  onComplete,
  settings,
}: {
  onComplete: () => void;
  settings: AppAccessibility;
  handoff?: boolean;
}) {
  const { color, mode } = useTransitTheme();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const completed = useRef(false);
  useEffect(() => {
    if (!ready || !settings.foreground || completed.current) return;
    completed.current = true;
    nativeFrameReady();
    onComplete();
  }, [ready, settings.foreground, onComplete]);
  return (
    <View
      testID="startup-bi"
      accessibilityLabel="TripPrint"
      style={[s.screen, { backgroundColor: color.canvas }]}
    >
      {failed ? (
        <Text style={s.fallback} onLayout={() => setReady(true)}>
          TripPrint
        </Text>
      ) : (
        <Image
          source={
            mode === 'dark'
              ? require('../../../../assets/brand/tripprint-v1/TripPrint_logo-horizontal-white_1024x320.png')
              : require('../../../../assets/brand/tripprint-v1/tripprint-wordmark-en.png')
          }
          resizeMode="contain"
          style={s.logo}
          onLoad={() => setReady(true)}
          onError={() => setFailed(true)}
          accessible={false}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  logo: { width: 200, height: 64 },
  fallback: { fontSize: 32, lineHeight: 40, fontWeight: '700' },
});
