'use client';
import { Column } from '@umami/react-zen';
import { FeaturePlaceholder } from '@/components/common/FeaturePlaceholder';
import { useNavigation } from '@/components/hooks';
import { Share2 } from '@/components/icons';
import { WebsiteHeader } from '../WebsiteHeader';

export function MasterGraphPage({ websiteId }: { websiteId: string }) {
  const { renderUrl } = useNavigation();

  return (
    <Column>
      <WebsiteHeader />
      <FeaturePlaceholder
        title="Master Navigation Graph"
        phase="Phase 2"
        icon={<Share2 />}
        description="Aggregated site-wide navigation graph highlighting common visitor paths, transition weights, loops, and drop-off points across anonymous visits."
        integrationNote="Aggregates consecutive url_path and event_name transitions from website_event via a new SQL query in src/queries/sql/journeys/ and renders weighted edges with @xyflow/react."
        primaryAction={{
          label: 'Existing Journeys Report',
          href: renderUrl(`/websites/${websiteId}/journeys`, false),
        }}
        secondaryAction={{
          label: 'Back to Overview',
          href: renderUrl(`/websites/${websiteId}`, false),
        }}
      />
    </Column>
  );
}
