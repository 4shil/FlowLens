'use client';
import { Column } from '@umami/react-zen';
import { FeaturePlaceholder } from '@/components/common/FeaturePlaceholder';
import { useNavigation } from '@/components/hooks';
import { ShieldAlert } from '@/components/icons';
import { WebsiteHeader } from '../WebsiteHeader';

export function AnomaliesPage({ websiteId }: { websiteId: string }) {
  const { renderUrl } = useNavigation();

  return (
    <Column>
      <WebsiteHeader />
      <FeaturePlaceholder
        title="Session Anomaly Detection"
        phase="Phase 3"
        icon={<ShieldAlert />}
        description="CPU-only Scikit-learn Isolation Forest scoring over anonymous session behavioral metrics (pageviews, custom events, visit count, duration, and path diversity)."
        integrationNote="Aggregates session metrics via Prisma, invokes ml/anomaly_detector.py on-demand via child_process.execFile, and surfaces verified anomaly scores without fabricated data."
        primaryAction={{
          label: 'Inspect Sessions',
          href: renderUrl(`/websites/${websiteId}/sessions`, false),
        }}
        secondaryAction={{
          label: 'Back to Overview',
          href: renderUrl(`/websites/${websiteId}`, false),
        }}
      />
    </Column>
  );
}
