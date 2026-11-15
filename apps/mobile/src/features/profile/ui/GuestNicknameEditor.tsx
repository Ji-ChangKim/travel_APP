import { useState } from 'react';
import { View } from 'react-native';
import {
  nicknameLength,
  nicknameValidationError,
  normalizeProfileNickname,
} from '@wherego/validation';
import type { Profile } from '@wherego/domain';
import Text from '@/components/ui/AppText';
import ActionSheet from '@/components/ui/ActionSheet';
import DesignButton from '@/components/ui/DesignButton';
import DesignInput from '@/components/ui/DesignInput';
import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import { saveGuestSession } from '@/services/guestAuthService';
import { useTripStore } from '@/stores/useTripStore';
import { styles } from '../styles/myAccountStyles';

// 게스트 닉네임은 이 기기에만 저장되므로 서버 중복 확인·변경 대기 없이 바로 바꾼다.
export default function GuestNicknameEditor({ guest }: { guest: Profile }) {
  useLocale();
  const [open, setOpen] = useState(false);
  const [nickname, setNickname] = useState(guest.nickname);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const validation = nicknameValidationError(nickname);

  async function save() {
    setSubmitted(true);
    if (validation || busy) return;
    const value = normalizeProfileNickname(nickname);
    setBusy(true);
    setFailed(false);
    try {
      await saveGuestSession({
        ...guest,
        nickname: value,
        nicknameConfigured: true,
        updatedAt: new Date().toISOString(),
      });
      useTripStore
        .getState()
        .updateProfile({ nickname: value, nicknameConfigured: true });
      setOpen(false);
    } catch {
      // 기기 저장이 실패하면 입력값을 유지하고 다시 시도할 수 있게 한다.
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DesignButton
        label={t('닉네임 변경')}
        onPress={() => {
          setNickname(guest.nickname);
          setSubmitted(false);
          setFailed(false);
          setOpen(true);
        }}
      />
      <ActionSheet
        visible={open}
        title={t('닉네임 변경')}
        onClose={() => setOpen(false)}
        dismissDisabled={busy}
      >
        <View style={styles.accountActions}>
          <DesignInput
            accessibilityLabel={t('닉네임')}
            value={nickname}
            onChangeText={setNickname}
            editable={!busy}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => {
              void save();
            }}
          />
          <Text style={styles.inputHint}>{nicknameLength(nickname)} / 10</Text>
          {submitted && validation ? (
            <Text accessibilityRole="alert" style={styles.inputHint}>
              {t(validation)}
            </Text>
          ) : null}
          {failed ? (
            <Text accessibilityRole="alert" style={styles.inputHint}>
              {t(
                '이 기기에 저장하지 못했어요. 저장 공간을 확인하고 다시 시도해 주세요.',
              )}
            </Text>
          ) : null}
          <DesignButton
            label={busy ? t('저장하고 있어요…') : t('저장')}
            variant="primary"
            disabled={busy}
            onPress={() => {
              void save();
            }}
          />
        </View>
      </ActionSheet>
    </>
  );
}
