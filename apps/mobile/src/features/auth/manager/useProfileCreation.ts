import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  nicknameValidationError,
  normalizeProfileNickname,
} from '@wherego/validation';
import type { Profile } from '@wherego/domain';
import { useTripStore } from '@/stores/useTripStore';
import { saveGuestSession } from '@/services/guestAuthService';
import {
  memberProfileError,
  nicknameAvailable,
  saveMemberNickname,
} from '@/features/profile/manager/memberProfileService';
import { changeMemberPhoto } from '@/features/profile/manager/memberProfilePhotoService';
import { authReturn } from '../model/authReturn';
import { completedDestination, needsProfileSetup } from '../model/destination';
import { useAuthReady } from './authReadiness';

// 화면 안 문구 대신 팝업으로 안내하는 상황이다.
export type ProfileNotice =
  { kind: 'taken' } | { kind: 'failed'; message: string } | { kind: 'leave' };

// 처음 시작하는 게스트·회원이 닉네임(필수)과 사진(회원만, 선택)을 정한 뒤 원래 목적지로 간다.
export function useProfileCreation() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const user = useTripStore((state) => state.currentUser);
  const guest = user?.authProvider === 'guest';
  // 아직 정하지 않은 기본 이름(‘여행자’)은 입력란에 미리 채우지 않는다.
  const [nickname, setNickname] = useState(
    user?.nicknameConfigured === false ? '' : (user?.nickname ?? ''),
  );
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState<ProfileNotice | null>(null);
  const validation = nicknameValidationError(nickname);
  const ready = useAuthReady((state) => state.ready);
  const pending = needsProfileSetup(user);

  // 로그인 전이면 로그인으로, 이미 프로필을 만든 사용자의 과거 링크는 입력 없이 원래 목적지로 보낸다.
  useEffect(() => {
    if (!ready || pending) return;
    if (!user) router.replace('/login');
    else void finish();
    // finish는 현재 주소의 복귀 정보만 사용하므로 계정·설정 상태가 바뀔 때만 다시 판단한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pending, user?.id]);

  // 저장한 프로필로 인증 전에 요청한 화면 또는 홈으로 이동한다.
  async function finish(): Promise<void> {
    const entry = authReturn(
      params.next,
      params.destination,
      params.tripId,
      params,
    );
    const target = await completedDestination(
      entry.next,
      entry.destination,
      entry.tripId,
      false,
      entry,
    );
    router.replace(target);
  }

  // 게스트는 이 기기에, 회원은 중복 확인 뒤 서버에 닉네임을 저장한다.
  async function saveNickname(account: Profile, value: string) {
    if (account.authProvider === 'guest') {
      const profile: Profile = {
        ...account,
        nickname: value,
        nicknameConfigured: true,
        updatedAt: new Date().toISOString(),
      };
      await saveGuestSession(profile);
      useTripStore
        .getState()
        .updateProfile({ nickname: value, nicknameConfigured: true });
      return true;
    }
    if (!(await nicknameAvailable(account.id, value))) {
      setNotice({ kind: 'taken' });
      return false;
    }
    useTripStore
      .getState()
      .updateProfile(await saveMemberNickname(account.id, value));
    return true;
  }

  async function submit(): Promise<void> {
    setSubmitted(true);
    if (!user || busy || validation) return;
    setBusy(true);
    try {
      if (await saveNickname(user, normalizeProfileNickname(nickname)))
        await finish();
    } catch (error) {
      setNotice({
        kind: 'failed',
        message: guest
          ? '이 기기에 저장하지 못했어요. 저장 공간을 확인하고 다시 시도해 주세요.'
          : memberProfileError(error),
      });
    } finally {
      setBusy(false);
    }
  }

  // 사진은 서버 프로필이 있는 Google 회원만 바꿀 수 있다.
  async function choosePhoto(camera: boolean): Promise<void> {
    if (!user || guest || busy) return;
    setBusy(true);
    try {
      const profile = await changeMemberPhoto(user.id, camera);
      if (profile) useTripStore.getState().updateProfile(profile);
    } catch (error) {
      setNotice({ kind: 'failed', message: memberProfileError(error) });
    } finally {
      setBusy(false);
    }
  }

  return {
    user,
    guest,
    // 입력이 필요한 사용자에게만 화면을 보여 주고, 나머지는 이동하는 동안 비워 둔다.
    showForm: ready && pending,
    nickname,
    busy,
    notice,
    // 입력 중에는 오류를 띄우지 않고, 시작을 누른 뒤에만 규칙을 알려 준다.
    validation: submitted ? validation : null,
    canSubmit: Boolean(user) && !busy && nickname.trim().length > 0,
    changeNickname: (value: string) => setNickname(value),
    submit,
    choosePhoto,
    askLeave: () => setNotice({ kind: 'leave' }),
    // 그만두면 로그인 선택으로 돌아가고, 다음 시작 때 프로필 만들기를 다시 묻는다.
    leave: () => {
      setNotice(null);
      router.replace('/login');
    },
    closeNotice: () => setNotice(null),
  };
}
