import { useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import useLoginController from '@/features/auth/manager/useLoginController';
import GoogleBrandButton from '@/features/auth/ui/GoogleBrandButton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ActionSheet from '@/components/ui/ActionSheet';
import { tp } from '@/features/localization/plannerCopy';
import { changeLanguage, useLocale } from '@/features/localization/localeState';
import { t } from '@/features/localization/translate';
import {
  transitRadius,
  transitSpace,
  useTransitTheme,
} from '@/constants/transitTheme';
import {
  PlannerButton,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import copy from './entryLayoutCopy.json';

export function LanguageChoice({
  onSelected,
  disabled = false,
}: { onSelected?: () => void; disabled?: boolean } = {}) {
  const locale = useLocale();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  function choose(language: typeof locale) {
    if (disabled || lock.current) return;
    lock.current = true;
    setBusy(true);
    void changeLanguage(language)
      .then(() => {
        setError(false);
        onSelected?.();
      })
      .catch(() => setError(true))
      .finally(() => {
        lock.current = false;
        setBusy(false);
      });
  }
  return (
    <View style={plannerUi.gap}>
      <View style={plannerUi.row}>
        {(['ko', 'ja', 'en'] as const).map((language, index) => (
          <PlannerButton
            key={language}
            label={['한국어 · KR', '日本語 · JP', 'English · EN'][index]}
            primary={locale === language}
            disabled={disabled || busy}
            onPress={() => choose(language)}
          />
        ))}
      </View>
      {error ? <PlannerNotice copy="changeLanguageFailed" warning /> : null}
    </View>
  );
}

export function WelcomeScreen() {
  const c = copy[useLocale()];
  const { mode } = useTransitTheme();
  const router = useRouter();
  const [languageOpen, setLanguageOpen] = useState(false);
  return (
    <PlannerScreen
      title="TripPrint"
      root
      testID="planner-welcome"
      contentStyle={s.welcomePage}
      actions={[
        { label: c.languageAction, onPress: () => setLanguageOpen(true) },
      ]}
      footer={
        <PlannerButton
          copy="start"
          primary
          icon="arrow-forward-outline"
          onPress={() => router.push('/login')}
        />
      }
    >
      <View testID="planner-welcome-identity" style={s.welcomeIdentity}>
        {mode !== 'dark' ? (
          <Image
            testID="planner-welcome-symbol"
            accessible={false}
            source={require('../../../../assets/brand/tripprint-v1/tripprint-app-icon-source.png')}
            resizeMode="contain"
            style={s.welcomeSymbol}
          />
        ) : null}
        <TripPrintWordmark welcome />
        <PlannerText muted align="center">
          {c.welcomeTagline}
        </PlannerText>
      </View>
      <View style={s.welcomeCaption}>
        <PlannerText role="support" muted align="center">
          {c.welcomeCaption}
        </PlannerText>
      </View>
      <ActionSheet
        visible={languageOpen}
        title={c.languageTitle}
        onClose={() => setLanguageOpen(false)}
      >
        <LanguageChoice onSelected={() => setLanguageOpen(false)} />
      </ActionSheet>
    </PlannerScreen>
  );
}

export function LoginScreen() {
  const c = copy[useLocale()];
  const { color } = useTransitTheme();
  const params = useLocalSearchParams<{
    next?: string;
    destination?: string;
    tripId?: string;
  }>();
  const login = useLoginController(
    params.next,
    params.destination,
    params.tripId,
  );
  const router = useRouter();
  const [guestOpen, setGuestOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  return (
    <PlannerScreen
      title={tp('login')}
      testID="planner-login"
      contentStyle={s.loginPage}
      actions={[
        {
          label: c.languageAction,
          disabled: login.busy,
          onPress: () => setLanguageOpen(true),
        },
      ]}
      footer={
        <>
          <GoogleBrandButton
            disabled={login.busy}
            busy={login.operation === 'google'}
            onPress={login.startGoogle}
          />
          <PlannerButton
            copy="guest"
            icon="phone-portrait-outline"
            disabled={login.busy}
            loading={login.operation === 'guest'}
            onPress={() => setGuestOpen(true)}
          />
        </>
      }
    >
      <View testID="planner-login-introduction" style={s.loginIntroduction}>
        <TripPrintWordmark />
        <View style={s.loginHeading}>
          <PlannerText role="display">{c.loginTitle}</PlannerText>
          <PlannerText muted>{c.loginDescription}</PlannerText>
        </View>
      </View>
      <View
        testID="planner-login-service"
        style={[s.servicePanel, { backgroundColor: color.selected }]}
      >
        <PlannerText role="bodyStrong">{c.serviceTitle}</PlannerText>
        <PlannerText role="support" muted>
          {c.serviceDescription}
        </PlannerText>
      </View>
      {login.error ? (
        <PlannerNotice warning>{t(login.error)}</PlannerNotice>
      ) : null}
      {login.currentUser ? (
        <PlannerButton
          copy="continue"
          disabled={login.busy}
          onPress={login.continueSession}
        />
      ) : null}
      <View style={s.loginSupport}>
        <PlannerText role="support" muted>
          {tp('importNote')}
        </PlannerText>
        <View style={plannerUi.row}>
          <PlannerButton
            copy="terms"
            quiet
            onPress={() =>
              router.push({
                pathname: '/planner/policy',
                params: { document: 'terms' },
              })
            }
          />
          <PlannerButton
            copy="privacy"
            quiet
            onPress={() =>
              router.push({
                pathname: '/planner/policy',
                params: { document: 'privacy' },
              })
            }
          />
        </View>
      </View>
      <ActionSheet
        visible={languageOpen}
        title={c.languageTitle}
        onClose={() => setLanguageOpen(false)}
      >
        <LanguageChoice
          disabled={login.busy}
          onSelected={() => setLanguageOpen(false)}
        />
      </ActionSheet>
      <ConfirmDialog
        visible={guestOpen}
        title={tp('guestStorage')}
        description={tp('guestNote')}
        onClose={() => setGuestOpen(false)}
        actions={[
          { label: tp('cancel'), onPress: () => setGuestOpen(false) },
          {
            label: tp('guest'),
            variant: 'primary',
            onPress: () => {
              setGuestOpen(false);
              login.startGuest();
            },
          },
        ]}
      />
    </PlannerScreen>
  );
}

function TripPrintWordmark({ welcome = false }: { welcome?: boolean }) {
  const { mode } = useTransitTheme();
  const { width } = useWindowDimensions();
  const gutter = width < 360 ? transitSpace[4] : transitSpace[5];
  const requestedWidth = welcome
    ? transitSpace[16] * 3 + transitSpace[4]
    : transitSpace[16] * 2 + transitSpace[12];
  // 정적 첫 렌더의 화면 폭은 0일 수 있어 로고를 음수 크기로 계산하지 않는다.
  const logoWidth = Math.min(
    requestedWidth,
    width > 0 ? width - gutter * 2 : requestedWidth,
  );
  const ratio = mode === 'dark' ? 1024 / 320 : 450 / 106;
  return (
    <Image
      accessible
      accessibilityLabel="TripPrint"
      source={
        mode === 'dark'
          ? require('../../../../assets/brand/tripprint-v1/TripPrint_logo-horizontal-white_1024x320.png')
          : require('../../../../assets/brand/tripprint-v1/tripprint-wordmark-en.png')
      }
      resizeMode="contain"
      style={[
        s.wordmark,
        !welcome && s.loginWordmark,
        { width: logoWidth, height: logoWidth / ratio },
      ]}
    />
  );
}

const s = StyleSheet.create({
  welcomePage: { gap: transitSpace[6] },
  welcomeIdentity: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: transitSpace[6],
    paddingVertical: transitSpace[12],
  },
  welcomeSymbol: {
    width: transitSpace[16] + transitSpace[8],
    height: ((transitSpace[16] + transitSpace[8]) * 216) / 337,
  },
  wordmark: {
    maxWidth: '100%',
  },
  loginWordmark: {
    alignSelf: 'flex-start',
  },
  welcomeCaption: {
    paddingBottom: transitSpace[6],
  },
  loginPage: {
    gap: transitSpace[8],
  },
  loginIntroduction: {
    gap: transitSpace[8],
    paddingTop: transitSpace[4],
  },
  loginHeading: {
    gap: transitSpace[4],
  },
  servicePanel: {
    padding: transitSpace[5],
    borderRadius: transitRadius.card,
    gap: transitSpace[2],
  },
  loginSupport: {
    marginTop: 'auto',
    gap: transitSpace[2],
  },
});
