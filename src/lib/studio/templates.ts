import type { DashboardTemplate } from './types';
import { createWidgetInstance } from './widget-registry';

export const DASHBOARD_TEMPLATES: DashboardTemplate[] = [
  {
    id: 'overview',
    title: 'Overview',
    description:
      'Complete default FlowLens workspace featuring global visitor map, user-flow Sankey diagram, traffic trends, and ML intelligence.',
    badge: 'Default',
    previewPattern: 'overview',
    widgets: [
      createWidgetInstance('compact_kpi_strip', {
        id: 'ov-kpis',
        title: 'Traffic Snapshot',
        subtitle: 'Visitors, sessions, and pageviews',
        colSpan: 4,
      }),
      createWidgetInstance('world_map', {
        id: 'ov-map',
        title: 'Global Visitor Map',
        subtitle: 'Country density & active markers',
        colSpan: 2,
        config: { limit: 5 },
      }),
      createWidgetInstance('user_flow_sankey', {
        id: 'ov-sankey',
        title: 'User Flow Sankey',
        subtitle: 'Primary navigation paths across your site',
        colSpan: 2,
        config: { limit: 7 },
      }),
      createWidgetInstance('line_chart', {
        id: 'ov-trend',
        title: 'Traffic Trend',
        subtitle: 'Pageviews over selected date range',
        colSpan: 2,
      }),
      createWidgetInstance('live_activity_feed', {
        id: 'ov-live',
        title: 'Recently Active Visitors',
        subtitle: 'Real-time visitor stream',
        colSpan: 2,
        config: { limit: 6 },
      }),
      createWidgetInstance('master_graph_preview', {
        id: 'ov-behavior',
        title: 'Behavioral Intelligence',
        subtitle: 'Master navigation summary & insights',
        colSpan: 2,
      }),
      createWidgetInstance('anomaly_summary', {
        id: 'ov-anomalies',
        title: 'Unusual Sessions (ML)',
        subtitle: 'CPU-only Isolation Forest overview',
        colSpan: 2,
      }),
      createWidgetInstance('top_pages', {
        id: 'ov-pages',
        title: 'Top Pages',
        subtitle: 'Most visited URL routes',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
      createWidgetInstance('traffic_sources', {
        id: 'ov-sources',
        title: 'Traffic Sources',
        subtitle: 'Top referrer origins',
        colSpan: 2,
        config: { breakdownType: 'referrer', limit: 6 },
      }),
    ],
  },
  {
    id: 'user-flow',
    title: 'User Flow',
    description:
      'End-to-end journey discovery combining aggregate Sankey flows, Master Graph insights, session traces, and conversion funnels.',
    badge: 'Journeys',
    previewPattern: 'flow',
    widgets: [
      createWidgetInstance('user_flow_sankey', {
        id: 'uf-sankey',
        title: 'Aggregate User Flow Sankey',
        subtitle: 'Dominant page-to-page navigation ribbons',
        colSpan: 4,
        config: { limit: 10 },
      }),
      createWidgetInstance('master_graph_preview', {
        id: 'uf-master',
        title: 'Master Navigation Graph',
        subtitle: 'Directed Directly-Follows Graph summary',
        colSpan: 2,
      }),
      createWidgetInstance('journey_preview', {
        id: 'uf-journeys',
        title: 'Individual Visitor Journeys & Playback',
        subtitle: 'Jump straight into session timelines',
        colSpan: 2,
        config: { limit: 5 },
      }),
      createWidgetInstance('funnel_widget', {
        id: 'uf-funnel',
        title: 'Storefront Step Progression',
        subtitle: 'Home -> Catalog -> Cart -> Checkout -> Confirmation',
        colSpan: 2,
      }),
      createWidgetInstance('top_pages', {
        id: 'uf-pages',
        title: 'Entry & Core Routes',
        subtitle: 'Highest traffic flow nodes',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
    ],
  },
  {
    id: 'visitor-intelligence',
    title: 'Visitor Intelligence',
    description:
      'Anonymous session roster, device and browser cohorts, geographic reach, and direct journey links.',
    badge: 'Sessions',
    previewPattern: 'visitors',
    widgets: [
      createWidgetInstance('compact_kpi_strip', {
        id: 'vi-kpis',
        title: 'Audience Totals',
        subtitle: 'Unique visitors, sessions, and pageviews',
        colSpan: 3,
      }),
      createWidgetInstance('donut_chart', {
        id: 'vi-devices',
        title: 'Device Share',
        subtitle: 'Client device mix',
        colSpan: 1,
        config: { breakdownType: 'device', limit: 5 },
      }),
      createWidgetInstance('recent_sessions', {
        id: 'vi-sessions',
        title: 'Recent Anonymous Sessions',
        subtitle: 'Click any session ID for playback & journey graph',
        colSpan: 3,
        config: { limit: 7 },
      }),
      createWidgetInstance('device_browser_split', {
        id: 'vi-browsers',
        title: 'Browsers',
        subtitle: 'Browser distribution',
        colSpan: 1,
        config: { breakdownType: 'browser', limit: 5 },
      }),
      createWidgetInstance('world_map', {
        id: 'vi-map',
        title: 'Visitor Regions',
        subtitle: 'Observed country breakdown',
        colSpan: 2,
      }),
      createWidgetInstance('journey_preview', {
        id: 'vi-journeys',
        title: 'Journey Inspector Links',
        subtitle: 'Individual visitor paths',
        colSpan: 2,
        config: { limit: 4 },
      }),
    ],
  },
  {
    id: 'behavior-analytics',
    title: 'Behavior Analytics',
    description:
      'Conversion funnels, engagement momentum, navigation transitions, and top content consumption.',
    badge: 'Behavior',
    previewPattern: 'behavior',
    widgets: [
      createWidgetInstance('funnel_widget', {
        id: 'ba-funnel',
        title: 'E-Commerce Conversion Funnel',
        subtitle: 'Step-by-step storefront progression',
        colSpan: 2,
      }),
      createWidgetInstance('area_chart', {
        id: 'ba-area',
        title: 'Engagement Volume',
        subtitle: 'Filled traffic area distribution',
        colSpan: 2,
      }),
      createWidgetInstance('user_flow_sankey', {
        id: 'ba-sankey',
        title: 'Navigation Transitions',
        subtitle: 'Most frequent user transitions',
        colSpan: 3,
        config: { limit: 8 },
      }),
      createWidgetInstance('traffic_sources', {
        id: 'ba-sources',
        title: 'Referrers',
        subtitle: 'Entry origins',
        colSpan: 1,
        config: { breakdownType: 'referrer', limit: 5 },
      }),
      createWidgetInstance('recent_sessions', {
        id: 'ba-sessions',
        title: 'Recent Sessions',
        subtitle: 'Recorded visitor traces',
        colSpan: 2,
        config: { limit: 6 },
      }),
      createWidgetInstance('top_pages', {
        id: 'ba-pages',
        title: 'Top Visited Pages',
        subtitle: 'Most visited routes',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
    ],
  },
  {
    id: 'global-audience',
    title: 'Global Audience',
    description:
      'Interactive world map centerpiece paired with client devices, browsers, referrer origins, and volume trend.',
    badge: 'Geography',
    previewPattern: 'audience',
    widgets: [
      createWidgetInstance('world_map', {
        id: 'ga-map',
        title: 'Interactive Global Audience Map',
        subtitle: 'Select any country chip to inspect visitor share',
        colSpan: 4,
        config: { limit: 8 },
      }),
      createWidgetInstance('donut_chart', {
        id: 'ga-devices',
        title: 'Device Split',
        subtitle: 'Screen & device form factors',
        colSpan: 1,
        config: { breakdownType: 'device', limit: 5 },
      }),
      createWidgetInstance('device_browser_split', {
        id: 'ga-browsers',
        title: 'Browser Share',
        subtitle: 'Client software mix',
        colSpan: 1,
        config: { breakdownType: 'browser', limit: 5 },
      }),
      createWidgetInstance('traffic_sources', {
        id: 'ga-sources',
        title: 'Traffic Sources',
        subtitle: 'Top referrer domains',
        colSpan: 2,
        config: { breakdownType: 'referrer', limit: 6 },
      }),
      createWidgetInstance('area_chart', {
        id: 'ga-area',
        title: 'Global Traffic Momentum',
        subtitle: 'Pageviews over selected period',
        colSpan: 3,
      }),
      createWidgetInstance('kpi_card', {
        id: 'ga-visitors',
        title: 'Unique Visitors',
        subtitle: 'Distinct visitors tracked',
        colSpan: 1,
        config: { metric: 'visitors', showComparison: true },
      }),
    ],
  },
  {
    id: 'ml-intelligence',
    title: 'ML Intelligence',
    description:
      'Unified behavioural intelligence featuring composite health, PCA clusters, Markov paths, UX friction heatmap, forecasts, and explainable findings.',
    badge: 'FlowLens 2.0 ML',
    previewPattern: 'ml',
    widgets: [
      createWidgetInstance('behavioral_health_card', {
        id: 'ml-health',
        title: 'Behavioral Health Index',
        subtitle: 'Transparent calculation across anomalies, friction, nav, and traffic',
        colSpan: 2,
      }),
      createWidgetInstance('anomaly_distribution', {
        id: 'ml-dist',
        title: 'Anomaly Score Distribution',
        subtitle: 'CPU-only Isolation Forest score buckets',
        colSpan: 2,
      }),
      createWidgetInstance('pca_cluster_scatter', {
        id: 'ml-pca',
        title: 'Visitor Clusters (2D PCA)',
        subtitle: 'K-Means cohorts selected via Silhouette score',
        colSpan: 2,
      }),
      createWidgetInstance('traffic_forecast_chart', {
        id: 'ml-forecast',
        title: 'Traffic Forecast (Holt-Winters)',
        subtitle: 'Historical vs predicted traffic & uncertainty intervals',
        colSpan: 2,
      }),
      createWidgetInstance('ux_friction_heatmap', {
        id: 'ml-friction',
        title: 'Page UX Friction Heatmap',
        subtitle: 'Observed loops, repeats, errors & dwell patterns',
        colSpan: 2,
      }),
      createWidgetInstance('predictive_navigation_tree', {
        id: 'ml-nav-tree',
        title: 'Predictive Navigation Tree',
        subtitle: 'Ranked Markov Chain transition probabilities',
        colSpan: 2,
      }),
      createWidgetInstance('model_evaluation_chart', {
        id: 'ml-eval',
        title: 'Model Health & Evaluation',
        subtitle: 'Training sample sufficiency and latency across all 6 engines',
        colSpan: 2,
      }),
      createWidgetInstance('feature_importance_chart', {
        id: 'ml-imp',
        title: 'Conversion Feature Importances',
        subtitle: 'Leakage-free Random Forest top predictors',
        colSpan: 2,
      }),
      createWidgetInstance('behavioral_findings_feed', {
        id: 'ml-findings',
        title: 'Explainable Behavioral Findings',
        subtitle: 'Evidence, limitations, and recommendations',
        colSpan: 4,
      }),
    ],
  },
  {
    id: 'live-monitor',
    title: 'Live Monitor',
    description:
      'Real-time visitor event stream, interval activity bars, live geographic markers, and active pages.',
    badge: 'Realtime',
    previewPattern: 'live',
    widgets: [
      createWidgetInstance('live_activity_feed', {
        id: 'lm-feed',
        title: 'Recently Active Visitors',
        subtitle: 'Realtime event & pageview feed',
        colSpan: 2,
        config: { limit: 8 },
      }),
      createWidgetInstance('bar_chart', {
        id: 'lm-bars',
        title: 'Interval Activity Cadence',
        subtitle: 'Recent pageview volume per bucket',
        colSpan: 2,
      }),
      createWidgetInstance('world_map', {
        id: 'lm-map',
        title: 'Global Activity Map',
        subtitle: 'Green dot indicates active countries',
        colSpan: 2,
        config: { limit: 6 },
      }),
      createWidgetInstance('top_pages', {
        id: 'lm-pages',
        title: 'Most Active Pages',
        subtitle: 'Current high-traffic paths',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
      createWidgetInstance('compact_kpi_strip', {
        id: 'lm-kpis',
        title: 'Session Totals',
        subtitle: 'Visitors, sessions, and pageviews',
        colSpan: 4,
      }),
    ],
  },
  {
    id: 'blank-custom',
    title: 'Blank Custom Dashboard',
    description: 'Clean starting canvas ready for custom widget selection.',
    badge: 'Custom',
    previewPattern: 'blank',
    widgets: [],
  },
];

export function getDashboardTemplate(id: string): DashboardTemplate {
  return DASHBOARD_TEMPLATES.find(t => t.id === id) || DASHBOARD_TEMPLATES[0];
}
