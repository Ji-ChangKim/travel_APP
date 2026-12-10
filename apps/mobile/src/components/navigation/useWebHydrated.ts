import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const subscribe = () => () => undefined;
const readyOnClient = () => true;
const readyOnServer = () => false;

// 정적 HTML과 웹의 첫 렌더에서 기기·계정 상태를 동일하게 보류한다.
export function useWebHydrated(): boolean {
  const hydrated = useSyncExternalStore(
    subscribe,
    readyOnClient,
    readyOnServer,
  );
  return Platform.OS !== 'web' || hydrated;
}
