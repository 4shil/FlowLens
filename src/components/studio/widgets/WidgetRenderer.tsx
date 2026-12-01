'use client';

import type { WidgetInstance } from '@/lib/studio/types';
import type { WidgetCardProps } from '../WidgetCard';
import { BreakdownWidget } from './BreakdownWidget';
import { IntelligenceWidgets } from './IntelligenceWidgets';
import { KpiWidget } from './KpiWidget';
import { SessionsAndFeedWidget } from './SessionsAndFeedWidget';
import { TimeSeriesWidget } from './TimeSeriesWidget';

export function WidgetRenderer({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  switch (widget.type) {
    case 'kpi_card':
      return <KpiWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'line_chart':
    case 'area_chart':
    case 'bar_chart':
      return <TimeSeriesWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'donut_chart':
    case 'top_pages':
    case 'traffic_sources':
    case 'device_browser_split':
      return <BreakdownWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'recent_sessions':
    case 'live_activity_feed':
      return <SessionsAndFeedWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'anomaly_summary':
    case 'journey_preview':
    case 'master_graph_preview':
    case 'funnel_widget':
      return <IntelligenceWidgets websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    default:
      return null;
  }
}
