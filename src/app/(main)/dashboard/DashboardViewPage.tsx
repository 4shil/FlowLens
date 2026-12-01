'use client';
import { Column, Row } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { BoardControls } from '@/app/(main)/boards/[boardId]/BoardControls';
import { BoardViewBody } from '@/app/(main)/boards/[boardId]/BoardViewBody';
import { Empty } from '@/components/common/Empty';
import { PageBody } from '@/components/common/PageBody';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { StudioDashboard } from '@/components/studio/StudioDashboard';
import { DashboardProvider } from './DashboardProvider';
import { DashboardViewHeader } from './DashboardViewHeader';

function DashboardContent() {
  const { board } = useBoard();
  const { t, messages } = useMessages();
  const rows = board?.parameters?.rows ?? [];
  const hasComponents = rows.some(row => row.columns?.some(column => !!column.component));

  if (!hasComponents) {
    return <Empty message={t(messages.emptyDashboard)} />;
  }

  return <BoardViewBody />;
}

export function DashboardViewPage() {
  const { teamId, router } = useNavigation();
  const [mode, setMode] = useState<'studio' | 'classic'>('studio');

  useEffect(() => {
    if (teamId) {
      router.replace('/dashboard');
    }
  }, [teamId, router]);

  if (teamId) {
    return null;
  }

  return (
    <DashboardProvider>
      <PageBody>
        <Column gap="3">
          <DashboardViewHeader />
          <Row gap="2">
            <button
              type="button"
              onClick={() => setMode('studio')}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid var(--fl-border-subtle)',
                background: mode === 'studio' ? 'var(--zen-primary)' : 'var(--zen-surface)',
                color: mode === 'studio' ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              FlowLens Studio
            </button>
            <button
              type="button"
              onClick={() => setMode('classic')}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid var(--fl-border-subtle)',
                background: mode === 'classic' ? 'var(--zen-primary)' : 'var(--zen-surface)',
                color: mode === 'classic' ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Classic Board
            </button>
          </Row>
          {mode === 'studio' ? (
            <StudioDashboard />
          ) : (
            <>
              <BoardControls />
              <DashboardContent />
            </>
          )}
        </Column>
      </PageBody>
    </DashboardProvider>
  );
}
