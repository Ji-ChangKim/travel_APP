import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { nicknameLength } from '@wherego/validation';
import ScreenHeader from '@/components/navigation/ScreenHeader';
import TripPrintLoading from '@/components/feedback/TripPrintLoading';
import CenteredNoticeModal from '@/components/ui/CenteredNoticeModal';
import DesignButton from '@/components/ui/DesignButton';
import DesignInput from '@/components/ui/DesignInput';
import Text from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { useLocale } from '@/features/localization/localeState';
import { t } from '@/features/localization/translate';
import {
  memberPhotoSource,
  releaseMemberPhotoSource,
} from '@/features/profile/manager/memberProfilePhotoService';
import {
  useProfileCreation,
  type ProfileNotice,
} from '../manager/useProfileCreation';
import { profileSetupStyles as s } from '../styles/profileSetupStyles';

// 처음 시작할 때 닉네임(필수)과 사진(Google 회원, 선택)을 정한다.
export default function ProfileSetupScreen() {
  useLocale();
  const profile = useProfileCreation();
  const photo = useMemberPhoto(
    profile.guest ? undefined : profile.user?.id,
    profile.user?.avatarUrl ?? undefined,
  );
  return (
    <SafeAreaView style={s.screen}>
      <ScreenHeader
        title={t('프로필 만들기')}
        onBack={
          profile.busy || !profile.showForm ? undefined : profile.askLeave
        }
      />
      {!profile.showForm ? (
        <TripPrintLoading />
      ) : (
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text accessibilityRole="header" style={s.title}>
            {t('여행에서 쓸 이름을 정해 주세요')}
          </Text>
          {!profile.guest && (
            <View style={s.portraitGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('프로필 사진 선택 (선택)')}
                disabled={profile.busy}
                onPress={() => {
                  void profile.choosePhoto(false);
                }}
                style={s.portraitButton}
              >
                {photo ? (
                  <Image source={photo} style={s.portrait} />
                ) : (
                  <View style={[s.portrait, centered]}>
                    <Ionicons name="person" size={52} color={colors.muted} />
                  </View>
                )}
                <View style={s.camera} accessible={false}>
                  <Ionicons name="camera" size={18} color={colors.textLight} />
                </View>
              </Pressable>
              <Text style={s.body}>{t('사진은 나중에 추가해도 돼요')}</Text>
            </View>
          )}
          <View style={s.field}>
            <Text style={s.label}>{t('닉네임')}</Text>
            <DesignInput
              accessibilityLabel={t('닉네임')}
              value={profile.nickname}
              onChangeText={profile.changeNickname}
              editable={!profile.busy}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => {
                void profile.submit();
              }}
            />
            <Text style={s.counter}>
              {nicknameLength(profile.nickname)} / 10
            </Text>
            {profile.validation ? (
              <Text accessibilityRole="alert" style={s.error}>
                {t(profile.validation)}
              </Text>
            ) : null}
          </View>
          <View style={s.footer}>
            <DesignButton
              label={profile.busy ? t('저장하고 있어요…') : t('시작하기')}
              variant="primary"
              disabled={!profile.canSubmit}
              onPress={() => {
                void profile.submit();
              }}
            />
          </View>
        </ScrollView>
      )}
      <ProfileNoticeModal
        notice={profile.notice}
        onClose={profile.closeNotice}
        onLeave={profile.leave}
      />
    </SafeAreaView>
  );
}

const centered = { alignItems: 'center', justifyContent: 'center' } as const;

// 중복 닉네임·저장 실패·그만두기를 팝업으로 안내한다.
function ProfileNoticeModal({
  notice,
  onClose,
  onLeave,
}: {
  notice: ProfileNotice | null;
  onClose: () => void;
  onLeave: () => void;
}) {
  useLocale();
  if (notice?.kind === 'leave')
    return (
      <CenteredNoticeModal
        visible
        title={t('프로필 만들기를 그만둘까요?')}
        paragraphs={[t('닉네임을 정해야 여행을 시작할 수 있어요.')]}
        onClose={onClose}
      >
        <DesignButton
          label={t('계속 만들기')}
          variant="primary"
          onPress={onClose}
        />
        <DesignButton label={t('그만두기')} onPress={onLeave} />
      </CenteredNoticeModal>
    );
  return (
    <CenteredNoticeModal
      visible={notice !== null}
      title={
        notice?.kind === 'taken'
          ? t('이미 사용 중인 닉네임이에요')
          : t('프로필을 저장하지 못했어요')
      }
      paragraphs={[
        notice?.kind === 'taken'
          ? t('다른 닉네임을 입력해 주세요.')
          : t(notice?.kind === 'failed' ? notice.message : ''),
      ]}
      onClose={onClose}
    >
      <DesignButton
        label={notice?.kind === 'taken' ? t('다시 입력') : t('확인')}
        variant="primary"
        onPress={onClose}
      />
    </CenteredNoticeModal>
  );
}

// 회원 사진은 인증된 요청으로 받아 화면 메모리에서만 보여 준다.
function useMemberPhoto(
  userId: string | undefined,
  url: string | undefined,
): ImageSourcePropType | undefined {
  // 불러온 사진은 계정·주소 키와 함께 보관해 다른 사진이 잠시 섞여 보이지 않게 한다.
  const key = userId && url ? `${userId}:${url}` : '';
  const [loaded, setLoaded] = useState<{
    key: string;
    source: ImageSourcePropType;
  }>();
  useEffect(() => {
    if (!userId || !url) return;
    let active = true;
    let source: ImageSourcePropType | undefined;
    memberPhotoSource(userId, url)
      .then((value) => {
        source = value;
        if (active) setLoaded({ key: `${userId}:${url}`, source: value });
        else releaseMemberPhotoSource(value);
      })
      .catch(() => {
        // 사진을 못 불러와도 기본 아이콘으로 프로필 만들기를 계속한다.
      });
    return () => {
      active = false;
      if (source) releaseMemberPhotoSource(source);
    };
  }, [userId, url]);
  return key && loaded?.key === key ? loaded.source : undefined;
}
