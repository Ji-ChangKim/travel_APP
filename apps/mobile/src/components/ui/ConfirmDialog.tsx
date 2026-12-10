import type { ReactNode } from 'react';
import ActionSheet from './ActionSheet';
import DesignButton from './DesignButton';
import Text from './AppText';
import { transitType, useTransitTheme } from '@/constants/transitTheme';
import { orderedActions, type DialogAction } from './dialogActions';

export type { DialogAction };

export default function ConfirmDialog({
  visible,
  title,
  description,
  actions,
  children,
  onClose,
  busy = false,
  priority = 100,
  showCloseButton = true,
}: {
  visible: boolean;
  title: string;
  description?: string;
  actions: readonly DialogAction[];
  children?: ReactNode;
  onClose: () => void;
  busy?: boolean;
  priority?: number;
  showCloseButton?: boolean;
}) {
  const { color } = useTransitTheme();
  return (
    <ActionSheet
      visible={visible}
      title={title}
      variant="confirm"
      dismissDisabled={busy}
      priority={priority}
      showCloseButton={showCloseButton}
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
      {orderedActions(actions).map((action, index) => (
        <DesignButton
          key={`${index}:${action.label}`}
          {...action}
          disabled={busy || action.disabled}
        />
      ))}
    </ActionSheet>
  );
}
