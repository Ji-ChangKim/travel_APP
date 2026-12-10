import { t } from '@/features/localization/translate';
import { useLocale } from '@/features/localization/localeState';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Modal from './AppModal';
import ScreenTitle from '../navigation/ScreenTitle';
import HeaderAction from '../navigation/HeaderAction';
import { numberToken, useTransitTheme } from '@/constants/transitTheme';

// 선택 목록은 하단 시트로, 한 번의 결정은 중앙 확인으로 표시한다.
export default function ActionSheet({
  visible,
  title,
  onClose,
  children,
  priority = 0,
  variant = 'sheet',
  dismissDisabled = false,
  showCloseButton = true,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  priority?: number;
  variant?: 'sheet' | 'confirm';
  dismissDisabled?: boolean;
  showCloseButton?: boolean;
}) {
  useLocale();
  // 하단 시스템 영역과 키보드 탐색을 공통 모달 계층에서 보호한다.
  const insets = useSafeAreaInsets();
  const { color } = useTransitTheme();
  function closeSheet(): void {
    // 확정 요청 처리 중에는 닫기·배경·시스템 뒤로로 중복 행동을 시작하지 않는다.
    return dismissDisabled ? undefined : onClose();
  }
  return (
    <Modal
      native
      transparent
      visible={visible}
      accessibilityLabel={title}
      priority={priority}
      animationType={variant === 'confirm' ? 'fade' : 'slide'}
      onRequestClose={closeSheet}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[s.layer, variant === 'confirm' && s.centerLayer]}
      >
        <Pressable
          testID="action-sheet-dismiss"
          accessible={false}
          // 배경 탭 닫기는 보조 조작이다. 웹 키보드 초점이 보이지 않는 배경이 아니라
          // 시트 안의 첫 조작(닫기)으로 가도록 초점 대상에서 뺀다.
          focusable={false}
          tabIndex={-1}
          style={StyleSheet.absoluteFill}
          disabled={dismissDisabled}
          onPress={closeSheet}
        />
        <View
          testID="action-sheet"
          accessibilityViewIsModal
          style={[
            s.sheet,
            {
              backgroundColor: color.raised,
              borderColor: color.border,
              shadowColor: color.shadow,
            },
            variant === 'confirm' && s.confirm,
            {
              // 팝업 규격: 대화상자 안쪽 여백 24, 시트는 안전 영역을 지키는 16 이상.
              paddingBottom:
                variant === 'confirm'
                  ? numberToken('component.dialog.padding')
                  : Math.max(16, insets.bottom),
              marginTop: insets.top + 16,
            },
          ]}
        >
          {variant === 'sheet' && (
            <View
              accessible={false}
              style={[s.handle, { backgroundColor: color.control }]}
            />
          )}
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              s.content,
              variant === 'confirm' && s.confirmContent,
            ]}
          >
            <View style={s.titleRow}>
              <ScreenTitle grow>{title}</ScreenTitle>
              {showCloseButton && (
                <HeaderAction
                  icon="close"
                  label={t('닫기')}
                  disabled={dismissDisabled}
                  onPress={closeSheet}
                />
              )}
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end' },
  centerLayer: { justifyContent: 'center', paddingHorizontal: 20 },
  confirm: {
    width: '100%',
    maxWidth: numberToken('component.dialog.maxWidth'),
    alignSelf: 'center',
    borderRadius: 24,
    paddingTop: numberToken('component.dialog.padding'),
    elevation: numberToken('primitive.elevation.modal.nativeElevation'),
    shadowOpacity: numberToken('primitive.elevation.modal.opacity'),
    shadowRadius: numberToken('primitive.elevation.modal.blur'),
    shadowOffset: {
      width: 0,
      height: numberToken('primitive.elevation.modal.y'),
    },
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  sheet: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 4,
  },
  handle: {
    width: numberToken('component.bottomSheet.handleWidth'),
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginVertical: 12,
  },
  content: { paddingHorizontal: 20, paddingBottom: 8, gap: 16 },
  confirmContent: {
    paddingHorizontal: numberToken('component.dialog.padding'),
  },
});
