import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import CenteredNoticeModal from '@/components/ui/CenteredNoticeModal';
import DesignButton from '@/components/ui/DesignButton';

// 게스트를 고르는 순간에만 저장 범위를 알려 화면의 안내문을 줄인다.
export default function GuestStartConfirm({
  visible,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useLocale();
  return (
    <CenteredNoticeModal
      visible={visible}
      title={t('게스트로 시작할까요?')}
      paragraphs={[
        t('여행 기록은 이 기기에만 저장돼요. 앱을 지우면 복구할 수 없어요.'),
        t('Google 계정으로 시작하면 기기를 바꿔도 이어서 쓸 수 있어요.'),
      ]}
      onClose={onClose}
    >
      <DesignButton
        label={t('게스트로 시작')}
        variant="primary"
        onPress={() => {
          onClose();
          onConfirm();
        }}
      />
      <DesignButton label={t('취소')} onPress={onClose} />
    </CenteredNoticeModal>
  );
}
