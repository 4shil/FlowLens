'use client';
import { Column, Heading, Icon, Row, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { LinkButton } from '@/components/common/LinkButton';

export interface FeaturePlaceholderProps {
  title: string;
  phase: string;
  description: string;
  icon: ReactNode;
  integrationNote: string;
  primaryAction?: {
    label: string;
    href: string;
  };
  secondaryAction?: {
    label: string;
    href: string;
  };
}

export function FeaturePlaceholder({
  title,
  phase,
  description,
  icon,
  integrationNote,
  primaryAction,
  secondaryAction,
}: FeaturePlaceholderProps) {
  return (
    <Column
      gap="5"
      padding="6"
      border
      borderRadius
      backgroundColor="surface"
      marginTop="4"
      role="region"
      aria-label={title}
    >
      <Row alignItems="center" justifyContent="space-between" wrap="wrap" gap="3">
        <Row alignItems="center" gap="3">
          <Icon size="lg" color="muted">
            {icon}
          </Icon>
          <Column gap="1">
            <Heading size="xl">{title}</Heading>
            <Text color="muted" size="sm">
              Scheduled for {phase} — not yet implemented
            </Text>
          </Column>
        </Row>
      </Row>

      <Text>{description}</Text>

      <Column padding="4" borderRadius backgroundColor="surface-sunken" gap="2">
        <Text weight="bold" size="sm">
          Planned Integration Point
        </Text>
        <Text color="muted" size="sm">
          {integrationNote}
        </Text>
      </Column>

      {(primaryAction || secondaryAction) && (
        <Row gap="3" wrap="wrap">
          {primaryAction && (
            <LinkButton href={primaryAction.href} variant="primary">
              {primaryAction.label}
            </LinkButton>
          )}
          {secondaryAction && (
            <LinkButton href={secondaryAction.href}>{secondaryAction.label}</LinkButton>
          )}
        </Row>
      )}
    </Column>
  );
}
