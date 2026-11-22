import type { ReactNode } from 'react';
import ActionSheet from './ActionSheet';
import DesignButton from './DesignButton';
import Text from './AppText';
import { transitType, useTransitTheme } from '@/constants/transitTheme';

export type DialogAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet' | 'destructive';
  disabled?: boolean;
  loading?: boolean;
};

export default function ConfirmDialog({
  visible,
  title,
  description,
  actions,
  children,
  onClose,
  busy = false,
  priority = 100,
}: {
  visible: boolean;
  title: string;
  description?: string;
  actions: readonly DialogAction[];
  children?: ReactNode;
  onClose: () => void;
  busy?: boolean;
  priority?: number;
}) {
  const { color } = useTransitTheme();
  return (
    <ActionSheet
      visible={visible}
      title={title}
      variant="confirm"
      dismissDisabled={busy}
      priority={priority}
      onClose={onClose}
    >
      {description ? (
        <Text
          style={{
            fontSize: transitType.body.fontSize,
            lineHeight: transitType.body.lineHeight,
            color: color.secondary,
          }}
        >
          {description}
        </Text>
      ) : null}
      {children}
      {actions.map((action, index) => (
        <DesignButton
          key={`${index}:${action.label}`}
          {...action}
          disabled={busy || action.disabled}
        />
      ))}
    </ActionSheet>
  );
}
