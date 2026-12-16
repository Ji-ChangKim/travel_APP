import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ZodError } from 'zod';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import Modal from '@/components/ui/AppModal';
import DesignButton from '@/components/ui/DesignButton';
import AppText from '@/components/ui/AppText';
import {
  numberToken,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { t } from '@/features/localization/translate';
import { signInWithEmail, signUpWithEmail } from '@/services/authService';
import { userFacingMessage } from '@/services/userFacingError';
import { emailLoginSchema, emailSignupSchema } from '../model/email';
import AuthInput from './AuthInput';

type Mode = 'login' | 'signup';

function emailFailure(error: unknown): string {
  if (error instanceof ZodError) {
    const message = error.issues[0]?.message;
    if (message && /[가-힣]/.test(message)) return message;
  }
  return userFacingMessage(error, '연결을 확인하고 다시 시도해 주세요.');
}

export default function EmailAuth({
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: {
  initialMode?: Mode;
  onClose: () => void;
  onAuthenticated: () => void | Promise<void>;
}) {
  useLocale();
  const { color } = useTransitTheme();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const signup = mode === 'signup';
  const title = t(signup ? '이메일 회원가입' : '이메일 로그인');
  function switchMode() {
    setMode(signup ? 'login' : 'signup');
    setPassword('');
    setConfirmation('');
    setError('');
  }
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (signup) {
        const input = emailSignupSchema.parse({
          email,
          password,
          confirmation,
        });
        await signUpWithEmail(input.email, input.password);
      } else {
        const input = emailLoginSchema.parse({ email, password });
        await signInWithEmail(input.email, input.password);
      }
      // 인증 서비스가 서명 세션을 기기에 저장한 뒤에만 원래 화면으로 돌아간다.
      await onAuthenticated();
    } catch (cause) {
      setError(emailFailure(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function close() {
    if (!lock.current) onClose();
  }
  return (
    <Modal
      native
      accessibilityLabel={title}
      animationType="slide"
      onRequestClose={close}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: color.surface }]}>
        <ScreenHeader title={title} disabled={busy} onBack={close} />
        <KeyboardAvoidingView
          style={styles.screen}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.form}
          >
            <AuthInput
              label={t('이메일')}
              placeholder="you@example.com"
              value={email}
              email
              maxLength={254}
              disabled={busy}
              onChange={(value) => {
                setEmail(value);
                setError('');
              }}
            />
            <AuthInput
              key={mode}
              label={t('비밀번호')}
              placeholder={t(signup ? '8자 이상 입력' : '비밀번호 입력')}
              value={password}
              secret
              newPassword={signup}
              maxLength={128}
              disabled={busy}
              onChange={(value) => {
                setPassword(value);
                setError('');
              }}
            />
            {signup && (
              <AuthInput
                label={t('비밀번호 확인')}
                placeholder={t('비밀번호 한 번 더 입력')}
                value={confirmation}
                secret
                newPassword
                maxLength={128}
                disabled={busy}
                onChange={(value) => {
                  setConfirmation(value);
                  setError('');
                }}
              />
            )}
            {error ? (
              <AppText
                accessibilityRole="alert"
                style={{ color: color.danger }}
              >
                {t(error)}
              </AppText>
            ) : null}
            <DesignButton
              variant="primary"
              label={t(signup ? '회원가입' : '이메일 로그인')}
              loading={busy}
              disabled={busy}
              onPress={() => void submit()}
            />
            <DesignButton
              variant="quiet"
              label={t(signup ? '이미 계정이 있어요' : '이메일로 회원가입')}
              disabled={busy}
              onPress={switchMode}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  form: {
    width: '100%',
    alignSelf: 'center',
    maxWidth: numberToken('layout.contentMax'),
    padding: transitSpace[4],
    gap: transitSpace[4],
  },
});
