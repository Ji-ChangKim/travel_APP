import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  nicknameValidationError,
  normalizeProfileNickname,
} from '@wherego/validation';
import { useTripStore } from '@/stores/useTripStore';
import { saveGuestSession } from '@/services/guestAuthService';
import {
  memberProfileError,
  nicknameAvailable,
  saveMemberNickname,
} from './memberProfileService';
import { changeMemberPhoto } from './memberProfilePhotoService';

export type ProfileEditError =
  | { kind: 'validation'; message: string }
  | { kind: 'taken' }
  | { kind: 'guestSaveFailed' }
  | { kind: 'member'; message: string };

// 마이 → 프로필 편집. 게스트는 이 기기에, 회원은 중복 확인 뒤 서버에 닉네임을 저장한다.
// 사진은 서버 프로필을 고칠 수 있는 Google 회원만 바꾼다.
export function useProfileEdit() {
  const router = useRouter();
  const cache = useQueryClient();
  const user = useTripStore((state) => state.currentUser);
  const guest = user?.authProvider === 'guest';
  const [nickname, setNickname] = useState(
    user?.nicknameConfigured === false ? '' : (user?.nickname ?? ''),
  );
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<ProfileEditError | null>(null);
  const validation = nicknameValidationError(nickname);
  // 회원 닉네임은 서버가 정한 변경 간격이 지나야 바꿀 수 있다.
  const cooldownUntil =
    !guest && user?.nicknameChangeAllowed === false
      ? user.nicknameNextChangeAt || null
      : null;
  const photoEditable = !guest && user?.canEditProfile === true;

  // 비동기 작업 중 계정이 바뀌면 이전 계정의 결과를 새 계정에 적용하지 않는다.
  const sameAccount = (id: string) =>
    useTripStore.getState().currentUser?.id === id;

  async function save(): Promise<void> {
    setSubmitted(true);
    if (!user || busy || validation || cooldownUntil) return;
    const value = normalizeProfileNickname(nickname);
    if (user.nicknameConfigured !== false && value === user.nickname) {
      router.back();
      return;
    }
    const id = user.id;
    setBusy(true);
    setError(null);
    try {
      if (guest) {
        await saveGuestSession({
          ...user,
          nickname: value,
          nicknameConfigured: true,
          updatedAt: new Date().toISOString(),
        });
        if (!sameAccount(id)) return;
        useTripStore
          .getState()
          .updateProfile({ nickname: value, nicknameConfigured: true });
      } else {
        if (!(await nicknameAvailable(id, value))) {
          if (sameAccount(id)) setError({ kind: 'taken' });
          return;
        }
        const profile = await saveMemberNickname(id, value);
        if (!sameAccount(id) || profile.id !== id) return;
        useTripStore.getState().updateProfile(profile);
        void cache.invalidateQueries({ queryKey: ['member-profile', id] });
      }
      router.back();
    } catch (failure) {
      if (!sameAccount(id)) return;
      setError(
        guest
          ? { kind: 'guestSaveFailed' }
          : { kind: 'member', message: memberProfileError(failure) },
      );
    } finally {
      setBusy(false);
    }
  }

  async function changePhoto(camera: boolean): Promise<void> {
    if (!user || !photoEditable || busy) return;
    const id = user.id;
    setBusy(true);
    setError(null);
    try {
      const profile = await changeMemberPhoto(id, camera);
      // 사용자가 고르기를 취소하면 null이 오고 아무것도 바꾸지 않는다.
      if (profile && sameAccount(id) && profile.id === id)
        useTripStore.getState().updateProfile(profile);
    } catch (failure) {
      if (sameAccount(id))
        setError({ kind: 'member', message: memberProfileError(failure) });
    } finally {
      setBusy(false);
    }
  }

  return {
    user,
    guest,
    nickname,
    busy,
    cooldownUntil,
    photoEditable,
    validation: submitted ? validation : null,
    error,
    canSave: Boolean(user) && !busy && !cooldownUntil && nickname.trim() !== '',
    changeNickname: (value: string) => {
      setNickname(value);
      setError(null);
    },
    save,
    changePhoto,
  };
}
