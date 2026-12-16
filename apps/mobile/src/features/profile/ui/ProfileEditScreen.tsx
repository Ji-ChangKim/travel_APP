import { useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { nicknameLength } from '@wherego/validation';
import ActionSheet from '@/components/ui/ActionSheet';
import DesignButton from '@/components/ui/DesignButton';
import { transitSpace } from '@/constants/transitTheme';
import { getLocale, useLocale } from '@/features/localization/localeState';
import { tp } from '@/features/localization/plannerCopy';
import { t } from '@/features/localization/translate';
import {
  PlannerButton,
  PlannerInput,
  PlannerLoading,
  PlannerNotice,
  PlannerScreen,
  PlannerText,
} from '@/features/travel-planner/ui/PlannerUi';
import { useTripStore } from '@/stores/useTripStore';
import {
  useProfileEdit,
  type ProfileEditError,
} from '../manager/useProfileEdit';
import ProfilePortrait from './ProfilePortrait';
import { useMemberPhoto } from './useMemberPhoto';

const subscribeHydration = () => () => undefined;
const clientHydrated = () => true;
const serverHydrated = () => false;

// 마이에서 여는 프로필 편집. 웹 정적 HTML과 첫 화면을 맞추기 위해 첫 렌더 뒤에 본문을 그린다.
export default function ProfileEditScreen() {
  useLocale();
  const owner = useTripStore((state) => state.currentUser?.id);
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydrated,
    serverHydrated,
  );
  if ((Platform.OS === 'web' && !hydrated) || !owner)
    return (
      <PlannerScreen title={tp('profileEdit')} testID="profile-edit">
        <PlannerLoading />
      </PlannerScreen>
    );
  return <ProfileEditPanel key={owner} />;
}

function ProfileEditPanel() {
  useLocale();
  const edit = useProfileEdit();
  const photo = useMemberPhoto(
    edit.guest ? undefined : edit.user?.id,
    edit.user?.avatarUrl ?? undefined,
  );
  const [photoOpen, setPhotoOpen] = useState(false);
  return (
    <PlannerScreen
      title={tp('profileEdit')}
      testID="profile-edit"
      footer={
        <PlannerButton
          label={edit.busy ? tp('profileSaving') : tp('saveChanges')}
          primary
          disabled={!edit.canSave}
          onPress={() => void edit.save()}
        />
      }
    >
      <ProfilePortrait
        photo={photo}
        editable={edit.photoEditable}
        disabled={edit.busy}
        onPress={() => setPhotoOpen(true)}
      />
      {edit.guest ? <PlannerNotice copy="guestPhotoNote" /> : null}
      <View style={s.field}>
        <PlannerInput
          label={tp('nicknameLabel')}
          value={edit.nickname}
          onChangeText={edit.changeNickname}
          editable={!edit.busy && !edit.cooldownUntil}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => void edit.save()}
          error={edit.validation ? t(edit.validation) : undefined}
        />
        <View style={s.hint}>
          <View style={s.hintCopy}>
            <PlannerText role="support" muted>
              {tp('nicknameRule')}
            </PlannerText>
          </View>
          <PlannerText role="support" muted>
            {`${nicknameLength(edit.nickname)} / 10`}
          </PlannerText>
        </View>
      </View>
      {edit.cooldownUntil ? (
        <PlannerNotice>
          {tp(
            'nicknameCooldown',
            new Intl.DateTimeFormat(getLocale(), {
              dateStyle: 'medium',
            }).format(new Date(edit.cooldownUntil)),
          )}
        </PlannerNotice>
      ) : null}
      {edit.error ? (
        <PlannerNotice warning>{errorText(edit.error)}</PlannerNotice>
      ) : null}
      <ActionSheet
        visible={photoOpen}
        title={tp('photoSheetTitle')}
        onClose={() => setPhotoOpen(false)}
      >
        <DesignButton
          label={tp('photoAlbum')}
          onPress={() => {
            setPhotoOpen(false);
            void edit.changePhoto(false);
          }}
        />
        <DesignButton
          label={tp('photoCamera')}
          onPress={() => {
            setPhotoOpen(false);
            void edit.changePhoto(true);
          }}
        />
      </ActionSheet>
    </PlannerScreen>
  );
}

function errorText(error: ProfileEditError): string {
  switch (error.kind) {
    case 'taken':
      return tp('nicknameTaken');
    case 'guestSaveFailed':
      return tp('guestProfileSaveFailed');
    default:
      return t(error.message);
  }
}

const s = StyleSheet.create({
  field: { gap: transitSpace[2] },
  hint: { flexDirection: 'row', gap: transitSpace[2] },
  hintCopy: { flex: 1, minWidth: 0 },
});
