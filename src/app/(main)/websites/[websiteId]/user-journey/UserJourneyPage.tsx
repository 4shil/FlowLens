'use client';
import { Column } from '@umami/react-zen';
import { FeaturePlaceholder } from '@/components/common/FeaturePlaceholder';
import { useNavigation } from '@/components/hooks';
import { Route } from '@/components/icons';
import { WebsiteHeader } from '../WebsiteHeader';

export function UserJourneyPage({ websiteId }: { websiteId: string }) {
  const { renderUrl } = useNavigation();

  return (
    <Column>
      <WebsiteHeader />
      <FeaturePlaceholder
        title="User Journey Graph"
        phase="Phase 2"
        icon={<Route />}
        description="Interactive per-session node-edge journey visualization showing chronological pageviews, custom events, and dwell-time deltas without capturing personal data."
        integrationNote="Reuses getSessionActivity (src/queries/sql/sessions/getSessionActivity.ts) and useSessionActivityQuery to feed a @xyflow/react graph inside SessionProfile."
        primaryAction={{
          label: 'View Sessions',
          href: renderUrl(`/websites/${websiteId}/sessions`, false),
        }}
        secondaryAction={{
          label: 'Existing Journeys Report',
          href: renderUrl(`/websites/${websiteId}/journeys`, false),
        }}
      />
    </Column>
  );
}
