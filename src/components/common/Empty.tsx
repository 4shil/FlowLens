import { Row } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';

export interface EmptyProps {
  message?: string;
}

export function Empty({ message }: EmptyProps) {
  const { t, messages } = useMessages();

  return (
    <Row
      color="muted"
      alignItems="center"
      justifyContent="center"
      width="100%"
      height="100%"
      minHeight="84px"
      padding="4"
      flexGrow={1}
      style={{
        borderRadius: 'var(--fl-radius-card, 12px)',
        border: '1px dashed var(--fl-border-subtle, rgba(148, 163, 184, 0.25))',
      }}
    >
      {message || t(messages.noDataAvailable)}
    </Row>
  );
}
