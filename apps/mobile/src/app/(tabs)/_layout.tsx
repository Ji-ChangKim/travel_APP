import { tabPageLayout } from '@/features/accessibility/PageTransition';
import { Tabs } from 'expo-router';

// 세 루트는 상태를 유지한다. 과거 탭 주소는 현재 루트로 복귀하는 별칭이다.
export default function TabLayout() {
  // 하단 메뉴는 루트의 공통 GNB 한 곳에서만 렌더링한다.
  return (
    <Tabs
      screenLayout={tabPageLayout}
      tabBar={() => {
        // 숨긴 기본 탭 바와 공통 GNB가 중복되지 않게 한다.
        return null;
      }}
      screenOptions={{ animation: 'none', headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: '내 여행' }} />
      <Tabs.Screen name="plans" options={{ title: '내 여행', href: null }} />
      <Tabs.Screen
        name="footprints"
        options={{ title: '내 여행', href: null }}
      />
      <Tabs.Screen name="community" options={{ title: '발자국', href: null }} />
      <Tabs.Screen name="places" options={{ title: '장소 찾기' }} />
      <Tabs.Screen name="my" options={{ title: '계정' }} />
    </Tabs>
  );
}
