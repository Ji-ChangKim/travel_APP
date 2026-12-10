import { z } from 'zod';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// 약관 문서가 바뀌면 이 값을 올려 다시 동의를 받는다.
export const serviceConsentVersion = '2026-11-22';

// 실제 문서가 있는 필수 항목만 받는다. 위치기반 약관·마케팅 수신은 문서와 발송 수단이 생기면 추가한다.
export const serviceConsentItems = ['terms', 'privacy'] as const;
export type ServiceConsentItem = (typeof serviceConsentItems)[number];

const recordSchema = z.object({
  version: z.string(),
  acceptedAt: z.string().datetime(),
});

const storageKey = (account: string) =>
  `tripprint.consent.${account.replace(/[^A-Za-z0-9_-]/g, '_')}`;

// 웹은 localStorage, 기기는 SecureStore에 계정별 동의 기록을 둔다.
async function readValue(key: string): Promise<string | null> {
  return Platform.OS === 'web'
    ? (globalThis.localStorage?.getItem(key) ?? null)
    : SecureStore.getItemAsync(key);
}

// 현재 버전 약관에 동의한 계정인지 확인한다. 기록을 읽지 못하면 다시 묻는다.
export async function hasServiceConsent(account: string): Promise<boolean> {
  try {
    const raw = await readValue(storageKey(account));
    const record = recordSchema.safeParse(raw ? JSON.parse(raw) : null);
    return record.success && record.data.version === serviceConsentVersion;
  } catch {
    return false;
  }
}

// 모든 필수 항목에 동의했을 때만 기록한다. 저장 실패는 호출한 화면이 안내한다.
export async function saveServiceConsent(
  account: string,
  accepted: readonly ServiceConsentItem[],
): Promise<void> {
  if (!serviceConsentItems.every((item) => accepted.includes(item)))
    throw new Error('required consent missing');
  const value = JSON.stringify({
    version: serviceConsentVersion,
    acceptedAt: new Date().toISOString(),
  });
  if (Platform.OS === 'web')
    globalThis.localStorage.setItem(storageKey(account), value);
  else await SecureStore.setItemAsync(storageKey(account), value);
}
