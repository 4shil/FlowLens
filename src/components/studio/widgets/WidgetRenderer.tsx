'use client';

import type { WidgetInstance } from '@/lib/studio/types';
import type { WidgetCardProps } from '../WidgetCard';
import { BreakdownWidget } from './BreakdownWidget';
import { CompactKpiStripWidget } from './CompactKpiStripWidget';
import { IntelligenceWidgets } from './IntelligenceWidgets';
import { KpiWidget } from './KpiWidget';
import { SessionsAndFeedWidget } from './SessionsAndFeedWidget';
import { TimeSeriesWidget } from './TimeSeriesWidget';
import { UserFlowSankeyWidget } from './UserFlowSankeyWidget';
import { WorldMapWidget } from './WorldMapWidget';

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
    case 'compact_kpi_strip':
      return <CompactKpiStripWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'world_map':
      return <WorldMapWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    case 'user_flow_sankey':
      return <UserFlowSankeyWidget websiteId={websiteId} widget={widget} cardProps={cardProps} />;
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
    case 'pca_cluster_scatter':
    case 'predictive_navigation_tree':
    case 'anomaly_distribution':
    case 'ux_friction_heatmap':
    case 'conversion_probability_chart':
    case 'traffic_forecast_chart':
    case 'feature_importance_chart':
    case 'model_evaluation_chart':
    case 'behavioral_health_card':
    case 'behavioral_findings_feed':
    case 'ai_custom_chart':
      return <IntelligenceWidgets websiteId={websiteId} widget={widget} cardProps={cardProps} />;
    default:
      return null;
  }
}
