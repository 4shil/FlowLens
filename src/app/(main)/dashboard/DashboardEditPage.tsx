'use client';
import { Column, Row } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { BoardControls } from '@/app/(main)/boards/[boardId]/BoardControls';
import { BoardEditBody } from '@/app/(main)/boards/[boardId]/BoardEditBody';
import { PageBody } from '@/components/common/PageBody';
import { useNavigation } from '@/components/hooks';
import { StudioDashboard } from '@/components/studio/StudioDashboard';
import { DashboardEditHeader } from './DashboardEditHeader';
import { DashboardProvider } from './DashboardProvider';

export function DashboardEditPage() {
  const { teamId, router } = useNavigation();
  const [mode, setMode] = useState<'studio' | 'classic'>('studio');

  useEffect(() => {
    if (teamId) {
      router.replace('/dashboard/edit');
    }
  }, [teamId, router]);

  if (teamId) {
    return null;
  }

  return (
    <DashboardProvider editing>
      <PageBody>
        <Column gap="3">
          <DashboardEditHeader />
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
              FlowLens Templates &amp; Studio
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
              Classic Board Designer
            </button>
          </Row>
          {mode === 'studio' ? (
            <StudioDashboard editing />
          ) : (
            <>
              <BoardControls />
              <BoardEditBody requiresBoardWebsite={false} />
            </>
          )}
        </Column>
      </PageBody>
    </DashboardProvider>
  );
}
