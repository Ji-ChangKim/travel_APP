import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { nicknameLength } from '@wherego/validation';
import TripPrintLoading from '@/components/feedback/TripPrintLoading';
import ActionSheet from '@/components/ui/ActionSheet';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DesignButton from '@/components/ui/DesignButton';
import { transitSpace } from '@/constants/transitTheme';
import { useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { t } from '@/features/localization/translate';
import { useMemberPhoto } from '@/features/profile/ui/useMemberPhoto';
import {
  PlannerButton,
  PlannerInput,
  PlannerScreen,
  PlannerText,
} from '@/features/travel-planner/ui/PlannerUi';
import {
  useProfileCreation,
  type ProfileNotice,
} from '../manager/useProfileCreation';
import OnboardingProgress from './OnboardingProgress';
import ProfilePortrait from '@/features/profile/ui/ProfilePortrait';

// 약관 동의 다음 단계. 닉네임(필수)과 사진(Google 회원, 선택)을 정한다.
export default function ProfileSetupScreen() {
  useLocale();
  const profile = useProfileCreation();
  const photo = useMemberPhoto(
    profile.guest ? undefined : profile.user?.id,
    profile.user?.avatarUrl ?? undefined,
  );
  const [photoOpen, setPhotoOpen] = useState(false);
  return (
    <PlannerScreen
      title={tp('profileHeader')}
      testID="onboarding-profile"
      onBack={profile.busy || !profile.showForm ? undefined : profile.askLeave}
      footer={
        profile.showForm ? (
          <PlannerButton
            label={profile.busy ? tp('profileSaving') : tp('profileStart')}
            primary
            disabled={!profile.canSubmit}
            onPress={() => void profile.submit()}
          />
        ) : undefined
      }
    >
      {!profile.showForm ? (
        <TripPrintLoading />
      ) : (
        <>
          <OnboardingProgress step={2} total={2} />
          <View style={s.heading}>
            <PlannerText role="display">{tp('profileTitle')}</PlannerText>
            <PlannerText muted>{tp('profileSub')}</PlannerText>
          </View>
          <ProfilePortrait
            photo={photo}
            editable={!profile.guest}
            disabled={profile.busy}
            onPress={() => setPhotoOpen(true)}
          />
          <View style={s.field}>
            <PlannerInput
              label={tp('nicknameLabel')}
              value={profile.nickname}
              onChangeText={profile.changeNickname}
              editable={!profile.busy}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => void profile.submit()}
              error={profile.validation ? t(profile.validation) : undefined}
            />
            <View style={s.hint}>
              <View style={s.hintCopy}>
                <PlannerText role="support" muted>
                  {tp('nicknameRule')}
                </PlannerText>
              </View>
              <PlannerText role="support" muted>
                {`${nicknameLength(profile.nickname)} / 10`}
              </PlannerText>
            </View>
          </View>
        </>
      )}
      <ActionSheet
        visible={photoOpen}
        title={tp('photoSheetTitle')}
        onClose={() => setPhotoOpen(false)}
      >
        <DesignButton
          label={tp('photoAlbum')}
          onPress={() => {
            setPhotoOpen(false);
            void profile.choosePhoto(false);
          }}
        />
        <DesignButton
          label={tp('photoCamera')}
          onPress={() => {
            setPhotoOpen(false);
            void profile.choosePhoto(true);
          }}
        />
      </ActionSheet>
      <ProfileNoticeModal
        notice={profile.notice}
        onClose={profile.closeNotice}
        onLeave={profile.leave}
      />
    </PlannerScreen>
  );
}

// 중복 닉네임·저장 실패·그만두기를 팝업으로 안내한다.
// 그만두기·중복 닉네임·저장 실패를 공통 확인 대화상자로 안내한다(다른 확인창과 같은 모양·순서).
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
      <ConfirmDialog
        visible
        title={t('프로필 만들기를 그만둘까요?')}
        description={t('닉네임을 정해야 여행을 시작할 수 있어요.')}
        onClose={onClose}
        actions={[
          { label: t('계속 만들기'), variant: 'primary', onPress: onClose },
          { label: t('그만두기'), onPress: onLeave },
        ]}
      />
    );
  return (
    <ConfirmDialog
      visible={notice !== null}
      title={
        notice?.kind === 'taken'
          ? t('이미 사용 중인 닉네임이에요')
          : t('프로필을 저장하지 못했어요')
      }
      description={
        notice?.kind === 'taken'
          ? t('다른 닉네임을 입력해 주세요.')
          : t(notice?.kind === 'failed' ? notice.message : '')
      }
      onClose={onClose}
      actions={[
        {
          label: notice?.kind === 'taken' ? t('다시 입력') : t('확인'),
          variant: 'primary',
          onPress: onClose,
        },
      ]}
    />
  );
}

const s = StyleSheet.create({
  heading: { gap: transitSpace[2] },
  field: { gap: transitSpace[2] },
  hint: { flexDirection: 'row', gap: transitSpace[2] },
  hintCopy: { flex: 1, minWidth: 0 },
});
