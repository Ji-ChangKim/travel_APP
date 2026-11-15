import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import CenteredNoticeModal from '@/components/ui/CenteredNoticeModal';
import DesignButton from '@/components/ui/DesignButton';
import type { AuthReturn } from '@/features/auth/model/authReturn';

type MemberIntent = NonNullable<AuthReturn['intentKey']>;

// 게스트가 계정이 필요한 기능을 누르면 로그인 화면으로 바로 보내지 않고 이유를 먼저 알린다.
const titles: Partial<Record<MemberIntent, string>> = {
  scan: '영수증 인식은 Google 계정이 필요해요',
  publish: '여행 공유는 Google 계정이 필요해요',
  'publish-record': '여행 공유는 Google 계정이 필요해요',
  invite: '동행 초대는 Google 계정이 필요해요',
};

export default function MemberRequiredNotice({
  intent,
  onLogin,
  onClose,
}: {
  intent: MemberIntent | null;
  onLogin: () => void;
  onClose: () => void;
}) {
  useLocale();
  return (
    <CenteredNoticeModal
      visible={intent !== null}
      title={t(
        (intent && titles[intent]) || '이 기능은 Google 계정이 필요해요',
      )}
      paragraphs={[
        t('로그인해도 지금까지 만든 여행은 이 기기에 그대로 남아요.'),
      ]}
      onClose={onClose}
    >
      <DesignButton
        label={t('Google 계정으로 로그인')}
        variant="primary"
        onPress={() => {
          onClose();
          onLogin();
        }}
      />
      <DesignButton label={t('취소')} onPress={onClose} />
    </CenteredNoticeModal>
  );
}
