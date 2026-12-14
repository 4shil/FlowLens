export type WidgetType =
  | 'compact_kpi_strip'
  | 'kpi_card'
  | 'world_map'
  | 'user_flow_sankey'
  | 'line_chart'
  | 'area_chart'
  | 'bar_chart'
  | 'donut_chart'
  | 'recent_sessions'
  | 'anomaly_summary'
  | 'top_pages'
  | 'traffic_sources'
  | 'device_browser_split'
  | 'live_activity_feed'
  | 'journey_preview'
  | 'master_graph_preview'
  | 'funnel_widget'
  | 'pca_cluster_scatter'
  | 'predictive_navigation_tree'
  | 'anomaly_distribution'
  | 'ux_friction_heatmap'
  | 'conversion_probability_chart'
  | 'traffic_forecast_chart'
  | 'feature_importance_chart'
  | 'model_evaluation_chart'
  | 'behavioral_health_card'
  | 'behavioral_findings_feed'
  | 'ai_custom_chart';

export type WidgetCategory = 'metrics' | 'charts' | 'behavior' | 'intelligence';

export interface WidgetConfig {
  metric?: 'pageviews' | 'visitors' | 'visits' | 'bounces' | 'totaltime';
  breakdownType?: 'path' | 'referrer' | 'browser' | 'os' | 'device' | 'country';
  limit?: number;
  funnelSteps?: string[];
  showComparison?: boolean;
  customChart?: Record<string, any>;
}

export interface WidgetSizeConstraints {
  minColSpan: number;
  maxColSpan: number;
  defaultColSpan: number;
  defaultRowSpan: number;
}

export interface WidgetDefinition extends WidgetSizeConstraints {
  type: WidgetType;
  label: string;
  description: string;
  category: WidgetCategory;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultConfig: WidgetConfig;
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  title: string;
  subtitle?: string;
  colSpan: number;
  rowSpan?: number;
  config?: WidgetConfig;
}

export interface DashboardTemplate {
  id: string;
  title: string;
  description: string;
  badge?: string;
  previewPattern?:
    | 'overview'
    | 'flow'
    | 'visitors'
    | 'behavior'
    | 'audience'
    | 'ml'
    | 'live'
    | 'blank';
  widgets: WidgetInstance[];
}

export interface StudioDashboardLayout {
  id: string;
  name: string;
  description: string;
  templateId: string;
  websiteId?: string;
  updatedAt: string;
  widgets: WidgetInstance[];
}
