'use client';

import { Column } from '@umami/react-zen';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { SessionsAndFeedWidget } from '@/components/studio/widgets/SessionsAndFeedWidget';
import { WorldMapWidget } from '@/components/studio/widgets/WorldMapWidget';
import { createWidgetInstance } from '@/lib/studio/widget-registry';

const mapWidget = createWidgetInstance('world_map', {
  id: 'live-visitor-map',
  title: 'Live Global Visitor Map',
  subtitle: 'Country-level visitor density & active locations',
  colSpan: 4,
  config: { limit: 12 },
});

const feedWidget = createWidgetInstance('live_activity_feed', {
  id: 'live-visitor-feed',
  title: 'Live Visitor Activity Stream',
  subtitle: 'Real-time recorded events and locations',
  colSpan: 4,
  config: { limit: 12 },
});

export function VisitorMapClient({ websiteId }: { websiteId: string }) {
  return (
    <Column gap="3">
      <WebsiteControls websiteId={websiteId} allowFilter={false} />
      <WorldMapWidget websiteId={websiteId} widget={mapWidget} />
      <SessionsAndFeedWidget websiteId={websiteId} widget={feedWidget} />
    </Column>
  );
}
