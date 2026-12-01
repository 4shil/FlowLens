import { Icon, Row, Text } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { AlertTriangle } from '@/components/icons';

export function ErrorMessage() {
  const { t, messages } = useMessages();

  return (
    <Row
      role="alert"
      alignItems="center"
      justifyContent="center"
      gap
      padding="4"
      width="100%"
      style={{
        borderRadius: 'var(--fl-radius-card, 12px)',
        border: '1px solid var(--fl-border-subtle, rgba(239, 68, 68, 0.25))',
        backgroundColor: 'var(--fl-surface-card, var(--zen-surface))',
      }}
    >
      <Icon style={{ color: '#ef4444' }}>
        <AlertTriangle />
      </Icon>
      <Text>{t(messages.error)}</Text>
    </Row>
  );
}
