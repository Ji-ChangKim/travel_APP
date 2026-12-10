import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { discoveryDestinations } from '@wherego/domain';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import useLoginController from '@/features/auth/manager/useLoginController';
import { socialAvailability } from '@/features/auth/manager/oauth';
import EmailAuth from '@/features/auth/ui/EmailAuth';
import GoogleBrandButton from '@/features/auth/ui/GoogleBrandButton';
import AppText from '@/components/ui/AppText';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ActionSheet from '@/components/ui/ActionSheet';
import { tp } from '@/features/localization/plannerCopy';
import { changeLanguage, useLocale } from '@/features/localization/localeState';
import { placeName, t } from '@/features/localization/translate';
import { numberToken, useTransitTheme } from '@/constants/transitTheme';
import {
  PlannerButton,
  PlannerNotice,
  PlannerText,
  plannerUi,
} from './PlannerUi';
import labels from './accountEntryCopy.json';
import copy from './entryLayoutCopy.json';
import AccountProviderRow from './AccountProviderRow';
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

type EntrySheet =
  'browse' | 'more' | 'language' | 'guest' | 'login' | 'signup' | null;
export function WelcomeScreen() {
  return <AccountEntry welcome />;
}
export function LoginScreen() {
  return <AccountEntry />;
}

function TextAction({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { color } = useTransitTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.link,
        { opacity: pressed || disabled ? 0.65 : 1 },
      ]}
    >
      <AppText style={[s.linkText, { color: color.secondary }]}>
        {label}
      </AppText>
    </Pressable>
  );
}

function AccountEntry({ welcome = false }: { welcome?: boolean }) {
  const locale = useLocale();
  const c = labels[locale],
    layout = copy[locale];
  const { color } = useTransitTheme();
  const router = useRouter();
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
  const [sheet, setSheet] = useState<EntrySheet>(null);
  const providers = useQuery({
    queryKey: ['auth', 'social-availability'],
    queryFn: socialAvailability,
    retry: false,
    staleTime: 60000,
  });
  const available = providers.data;
  const hasSocial =
    available &&
    (available.kakao ||
      available.naver ||
      available.facebook ||
      available.apple);
  const close = () => setSheet(null);
  return (
    <SafeAreaView
      style={[s.page, { backgroundColor: color.surface }]}
      testID={welcome ? 'planner-welcome' : 'planner-login'}
    >
      <ScreenHeader
        variant="account-entry"
        actions={[
          {
            label: c.browse,
            onPress: () => setSheet('browse'),
            disabled: login.busy,
          },
        ]}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        <View style={s.hero} testID="entry-hero">
          <Image
            accessible={false}
            resizeMode="contain"
            style={s.window}
            source={require('../../../../assets/illustrations/login/cabin-window.webp')}
          />
          <View style={s.heroText}>
            <AppText
              accessibilityRole="header"
              style={[s.heading, { color: color.text }]}
            >
              {c.title}
            </AppText>
            <PlannerText align="center" muted>
              {c.subtitle}
            </PlannerText>
          </View>
        </View>
        <View style={s.actions} testID="entry-account-actions">
          <View
            style={[
              s.bubble,
              {
                backgroundColor: color.surface,
                borderColor: color.border,
                shadowColor: color.shadow,
              },
            ]}
          >
            <PlannerText role="labelSmall" align="center">
              {c.quick}
            </PlannerText>
          </View>
          {available?.google ? (
            <GoogleBrandButton
              busy={login.operation === 'google'}
              disabled={login.busy}
              onPress={login.startGoogle}
            />
          ) : null}
          {!available || hasSocial ? (
            <AccountProviderRow
              available={available}
              busy={login.busy}
              operation={login.operation}
              onSelect={login.startSocial}
            />
          ) : (
            <PlannerButton
              copy="guest"
              disabled={login.busy}
              onPress={() => setSheet('guest')}
            />
          )}
          {providers.isError ? (
            <TextAction
              label={c.retry}
              disabled={providers.isFetching}
              onPress={() => void providers.refetch()}
            />
          ) : available && !available.google && !hasSocial ? (
            <PlannerText role="support" align="center" muted>
              {c.unavailable}
            </PlannerText>
          ) : null}
          {login.error && (
            <PlannerNotice warning>{t(login.error)}</PlannerNotice>
          )}
          {login.currentUser?.authProvider &&
            login.currentUser.authProvider !== 'guest' && (
              <PlannerButton
                copy="continue"
                onPress={login.continueSession}
                disabled={login.busy}
              />
            )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.email}
            disabled={login.busy}
            onPress={() => setSheet('login')}
            style={({ pressed }) => [
              s.email,
              {
                backgroundColor: pressed ? color.muted : color.surface,
                borderColor: color.border,
              },
            ]}
          >
            <Ionicons name="mail" size={19} color={color.secondary} />
            <PlannerText role="labelSmall">{c.email}</PlannerText>
          </Pressable>
          <View style={s.links}>
            <TextAction
              label={c.signup}
              disabled={login.busy}
              onPress={() => setSheet('signup')}
            />
            <View style={[s.divider, { backgroundColor: color.border }]} />
            <TextAction
              label={tp('help')}
              disabled={login.busy}
              onPress={() => router.push('/planner/help')}
            />
            <View style={[s.divider, { backgroundColor: color.border }]} />
            <TextAction
              label={c.more}
              disabled={login.busy}
              onPress={() => setSheet('more')}
            />
          </View>
        </View>
      </ScrollView>
      <ActionSheet
        visible={sheet === 'browse'}
        title={c.browseTitle}
        onClose={close}
      >
        {discoveryDestinations.map((city) => (
          <PlannerButton
            key={city.key}
            label={placeName(city.city)}
            onPress={() => {
              close();
              router.push({
                pathname: '/destinations/[key]',
                params: { key: city.key },
              });
            }}
          />
        ))}
        <PlannerButton copy="guest" onPress={() => setSheet('guest')} />
      </ActionSheet>
      <ActionSheet
        visible={sheet === 'more'}
        title={c.moreTitle}
        onClose={close}
      >
        {available?.google && (
          <GoogleBrandButton
            busy={login.operation === 'google'}
            disabled={login.busy}
            onPress={() => {
              close();
              login.startGoogle();
            }}
          />
        )}
        <PlannerButton copy="guest" onPress={() => setSheet('guest')} />
        <PlannerButton
          label={layout.languageAction}
          onPress={() => setSheet('language')}
        />
        {(['terms', 'privacy'] as const).map((document) => (
          <PlannerButton
            key={document}
            copy={document}
            quiet
            onPress={() => {
              close();
              router.push({
                pathname: '/planner/policy',
                params: { document },
              });
            }}
          />
        ))}
      </ActionSheet>
      <ActionSheet
        visible={sheet === 'language'}
        title={layout.languageTitle}
        onClose={close}
      >
        <LanguageChoice onSelected={close} />
      </ActionSheet>
      <ConfirmDialog
        visible={sheet === 'guest'}
        title={tp('guestStorage')}
        description={tp('guestNote')}
        onClose={close}
        actions={[
          { label: tp('cancel'), onPress: close },
          {
            label: tp('guest'),
            variant: 'primary',
            onPress: () => {
              close();
              login.startGuest();
            },
          },
        ]}
      />
      {(sheet === 'login' || sheet === 'signup') && (
        <EmailAuth
          initialMode={sheet}
          onClose={close}
          onAuthenticated={() => {
            close();
            login.continueSession();
          }}
        />
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: numberToken('component.accountEntry.maxWidth'),
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    gap: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  window: {
    width: numberToken('component.accountEntry.heroSize'),
    height: numberToken('component.accountEntry.heroSize'),
  },
  heroText: { alignItems: 'center', gap: 8 },
  heading: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '700',
    textAlign: 'center',
  },
  actions: { width: '100%', maxWidth: 316, alignSelf: 'center', gap: 12 },
  bubble: {
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 24,
    marginBottom: 8,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  email: {
    minHeight: 48,
    alignSelf: 'stretch',
    borderWidth: 1,
    borderRadius: 5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    marginTop: 8,
  },
  links: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  link: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  linkText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  divider: { height: 12, width: 1 },
});
