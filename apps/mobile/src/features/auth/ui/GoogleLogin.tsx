import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import CenteredNoticeModal from '@/components/ui/CenteredNoticeModal';
import DesignButton from '@/components/ui/DesignButton';
import { socialAvailability } from '../manager/oauth';
import GoogleBrandButton from './GoogleBrandButton';

// 현재 제공하는 Google 로그인만 서버 상태에 맞춰 시작한다.
// 이용할 수 없을 때는 화면에 안내문을 늘어놓지 않고, 버튼을 누른 사람에게만 팝업으로 알린다.
export default function GoogleLogin({
  busy,
  disabled,
  onPress,
}: {
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  presentation?: 'default' | 'welcome';
}) {
  useLocale();
  const [unavailable, setUnavailable] = useState(false);
  // 미등록 공급자를 실행하지 않고 조회 실패 시 재확인을 제공한다.
  const providers = useQuery({
    queryKey: ['social-providers'],
    queryFn: socialAvailability,
    retry: false,
  });
  return (
    <>
      <GoogleBrandButton
        disabled={disabled || busy || providers.isPending}
        busy={busy || providers.isFetching}
        onPress={() => {
          if (providers.data?.google) return onPress();
          return setUnavailable(true);
        }}
      />
      <CenteredNoticeModal
        visible={unavailable}
        title={t('Google 로그인에 연결하지 못했어요')}
        paragraphs={[
          t(
            '인터넷 연결을 확인하고 다시 시도해 주세요. 게스트로 먼저 시작할 수도 있어요.',
          ),
        ]}
        onClose={() => setUnavailable(false)}
      >
        <DesignButton
          label={providers.isFetching ? t('확인하고 있어요…') : t('다시 확인')}
          variant="primary"
          disabled={providers.isFetching}
          onPress={() => {
            // Google 이용 가능 여부만 다시 조회하고, 가능해지면 팝업을 닫는다.
            void providers.refetch().then((result) => {
              if (result.data?.google) setUnavailable(false);
            });
          }}
        />
        <DesignButton label={t('닫기')} onPress={() => setUnavailable(false)} />
      </CenteredNoticeModal>
    </>
  );
}
