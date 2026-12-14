'use client';
import { Column, Row } from '@umami/react-zen';
import { useState } from 'react';
import { ExpandedViewModal } from '@/app/(main)/websites/[websiteId]/ExpandedViewModal';
import { IntelligenceOverviewPage } from '@/app/(main)/websites/[websiteId]/intelligence/IntelligenceOverviewPage';
import { Panel } from '@/components/common/Panel';
import { useNavigation } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { UnitFilter } from '@/components/input/UnitFilter';
import { StudioDashboard } from '@/components/studio/StudioDashboard';
import type { AnnotationRange } from '@/lib/annotations';
import { AnnotationsButton } from './annotations/AnnotationsButton';
import { AnnotationsModal } from './annotations/AnnotationsModal';
import { WebsiteChart } from './WebsiteChart';
import { WebsiteControls } from './WebsiteControls';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';
import { WebsitePanels } from './WebsitePanels';

export function WebsitePage({ websiteId }: { websiteId: string }) {
  const { pathname } = useNavigation();
  const isShare = pathname.includes('/share/');
  const [viewMode, setViewMode] = useState<'intelligence' | 'studio' | 'classic'>(
    isShare ? 'classic' : 'intelligence',
  );
  const [annotationRange, setAnnotationRange] = useState<AnnotationRange | null>(null);

  return (
    <Column gap>
      {!isShare && (
        <Row gap="2" alignItems="center" wrap="wrap">
          <button
            type="button"
            data-test="website-view-intelligence-btn"
            onClick={() => setViewMode('intelligence')}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--fl-border-subtle)',
              background:
                viewMode === 'intelligence' ? 'var(--zen-primary)' : 'var(--zen-surface)',
              color: viewMode === 'intelligence' ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            AI Intelligence Overview
          </button>
          <button
            type="button"
            data-test="website-view-studio-btn"
            onClick={() => setViewMode('studio')}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--fl-border-subtle)',
              background: viewMode === 'studio' ? 'var(--zen-primary)' : 'var(--zen-surface)',
              color: viewMode === 'studio' ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Dashboard Studio
          </button>
          <button
            type="button"
            data-test="website-view-classic-btn"
            onClick={() => setViewMode('classic')}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--fl-border-subtle)',
              background: viewMode === 'classic' ? 'var(--zen-primary)' : 'var(--zen-surface)',
              color: viewMode === 'classic' ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Traffic Overview
          </button>
        </Row>
      )}

      {viewMode === 'intelligence' && !isShare ? (
        <IntelligenceOverviewPage websiteId={websiteId} />
      ) : viewMode === 'studio' && !isShare ? (
        <StudioDashboard fixedWebsiteId={websiteId} />
      ) : (
        <>
          <WebsiteControls websiteId={websiteId} allowBounceFilter={true} />
          <WebsiteMetricsBar websiteId={websiteId} showChange={true} />
          <Panel minHeight="520px">
            <Row justifyContent="end">
              <UnitFilter />
            </Row>
            <WebsiteChart
              websiteId={websiteId}
              showAnnotations
              allowBarDrill
              onAnnotationMoreClick={setAnnotationRange}
              legendActions={<AnnotationsButton websiteId={websiteId} />}
            />
          </Panel>
          <WebsitePanels websiteId={websiteId} />
          <ExpandedViewModal websiteId={websiteId} />
          <DialogButton
            isOpen={!!annotationRange}
            onOpenChange={isOpen => !isOpen && setAnnotationRange(null)}
            title={null}
            width="800px"
          >
            {({ close }) =>
              annotationRange && (
                <AnnotationsModal
                  websiteId={websiteId}
                  range={annotationRange}
                  onClose={() => {
                    close();
                    setAnnotationRange(null);
                  }}
                />
              )
            }
          </DialogButton>
        </>
      )}
    </Column>
  );
}
