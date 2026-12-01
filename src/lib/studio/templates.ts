import type { DashboardTemplate } from './types';
import { createWidgetInstance } from './widget-registry';

export const DASHBOARD_TEMPLATES: DashboardTemplate[] = [
  {
    id: 'executive-overview',
    title: 'Executive Overview',
    description: 'High-level traffic KPIs, trend charts, top pages, and referrer sources.',
    badge: 'Recommended',
    widgets: [
      createWidgetInstance('kpi_card', {
        id: 'exec-visitors',
        title: 'Unique Visitors',
        subtitle: 'Total unique visitors',
        colSpan: 1,
        config: { metric: 'visitors', showComparison: true },
      }),
      createWidgetInstance('kpi_card', {
        id: 'exec-pageviews',
        title: 'Total Pageviews',
        subtitle: 'Recorded page impressions',
        colSpan: 1,
        config: { metric: 'pageviews', showComparison: true },
      }),
      createWidgetInstance('kpi_card', {
        id: 'exec-visits',
        title: 'Total Visits',
        subtitle: 'Session visits recorded',
        colSpan: 1,
        config: { metric: 'visits', showComparison: true },
      }),
      createWidgetInstance('donut_chart', {
        id: 'exec-devices',
        title: 'Device Share',
        subtitle: 'Desktop vs. mobile split',
        colSpan: 1,
        config: { breakdownType: 'device', limit: 5 },
      }),
      createWidgetInstance('line_chart', {
        id: 'exec-trend',
        title: 'Traffic Trend',
        subtitle: 'Pageviews over selected date range',
        colSpan: 2,
      }),
      createWidgetInstance('top_pages', {
        id: 'exec-pages',
        title: 'Top Pages',
        subtitle: 'Most visited routes',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
      createWidgetInstance('traffic_sources', {
        id: 'exec-sources',
        title: 'Traffic Sources',
        subtitle: 'Top referrer domains',
        colSpan: 2,
        config: { breakdownType: 'referrer', limit: 6 },
      }),
      createWidgetInstance('anomaly_summary', {
        id: 'exec-anomaly',
        title: 'Anomaly Overview',
        subtitle: 'Isolation Forest session health',
        colSpan: 2,
      }),
    ],
  },
  {
    id: 'behavior-analytics',
    title: 'Behavior Analytics',
    description:
      'Deep dive into user journeys, master navigation graph, recent sessions, and browsers.',
    badge: 'Journeys',
    widgets: [
      createWidgetInstance('master_graph_preview', {
        id: 'beh-master',
        title: 'Master Navigation Graph',
        subtitle: 'Aggregated transition overview & insights',
        colSpan: 2,
      }),
      createWidgetInstance('journey_preview', {
        id: 'beh-journey',
        title: 'User Journey Preview',
        subtitle: 'Inspect individual visitor flows',
        colSpan: 2,
        config: { limit: 4 },
      }),
      createWidgetInstance('recent_sessions', {
        id: 'beh-sessions',
        title: 'Recent Sessions',
        subtitle: 'Latest anonymous visitor traces',
        colSpan: 2,
        config: { limit: 6 },
      }),
      createWidgetInstance('device_browser_split', {
        id: 'beh-browsers',
        title: 'Browser Distribution',
        subtitle: 'Top client browsers',
        colSpan: 1,
        config: { breakdownType: 'browser', limit: 5 },
      }),
      createWidgetInstance('top_pages', {
        id: 'beh-pages',
        title: 'Top Visited Pages',
        subtitle: 'Highest traffic routes',
        colSpan: 1,
        config: { breakdownType: 'path', limit: 5 },
      }),
    ],
  },
  {
    id: 'anomaly-intelligence',
    title: 'Anomaly Intelligence',
    description:
      'CPU-only Isolation Forest anomaly KPIs, rapid-activity monitoring, and flagged traces.',
    badge: 'ML Insights',
    widgets: [
      createWidgetInstance('anomaly_summary', {
        id: 'anom-summary',
        title: 'Isolation Forest Summary',
        subtitle: 'Flagged vs. normal session distribution',
        colSpan: 2,
      }),
      createWidgetInstance('bar_chart', {
        id: 'anom-bars',
        title: 'Activity Burst Profile',
        subtitle: 'Interval pageview spikes',
        colSpan: 2,
      }),
      createWidgetInstance('recent_sessions', {
        id: 'anom-sessions',
        title: 'Session Inspection Queue',
        subtitle: 'Click any session to inspect its journey & anomaly banner',
        colSpan: 2,
        config: { limit: 6 },
      }),
      createWidgetInstance('master_graph_preview', {
        id: 'anom-graph',
        title: 'Navigation Graph Context',
        subtitle: 'Overall transition baseline',
        colSpan: 2,
      }),
    ],
  },
  {
    id: 'live-monitor',
    title: 'Live Monitor',
    description: 'Realtime visitor activity feed, interval bars, and top active routes.',
    badge: 'Realtime',
    widgets: [
      createWidgetInstance('live_activity_feed', {
        id: 'live-feed',
        title: 'Live Activity Stream',
        subtitle: 'Active visitors & recent events',
        colSpan: 2,
        config: { limit: 8 },
      }),
      createWidgetInstance('bar_chart', {
        id: 'live-bars',
        title: 'Interval Activity',
        subtitle: 'Recent traffic cadence',
        colSpan: 2,
      }),
      createWidgetInstance('kpi_card', {
        id: 'live-visitors',
        title: 'Visitors',
        subtitle: 'Period unique visitors',
        colSpan: 1,
        config: { metric: 'visitors', showComparison: true },
      }),
      createWidgetInstance('kpi_card', {
        id: 'live-pageviews',
        title: 'Pageviews',
        subtitle: 'Period pageviews',
        colSpan: 1,
        config: { metric: 'pageviews', showComparison: true },
      }),
      createWidgetInstance('top_pages', {
        id: 'live-pages',
        title: 'Active Pages',
        subtitle: 'Most visited paths',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
    ],
  },
  {
    id: 'ecommerce-funnel',
    title: 'E-Commerce Funnel',
    description:
      'Storefront step progression, engagement area trend, product pages, and conversion KPIs.',
    badge: 'Storefront',
    widgets: [
      createWidgetInstance('funnel_widget', {
        id: 'ecom-funnel',
        title: 'Demo Store Conversion Funnel',
        subtitle: 'Home -> Catalog -> Cart -> Checkout -> Confirmation',
        colSpan: 2,
        config: {
          funnelSteps: [
            '/demo-store',
            '/demo-store/catalog',
            '/demo-store/cart',
            '/demo-store/checkout',
            '/demo-store/order-confirmation',
          ],
        },
      }),
      createWidgetInstance('area_chart', {
        id: 'ecom-area',
        title: 'Engagement Volume',
        subtitle: 'Storefront pageview momentum',
        colSpan: 2,
      }),
      createWidgetInstance('top_pages', {
        id: 'ecom-pages',
        title: 'Top Storefront Pages',
        subtitle: 'Catalog & product routes',
        colSpan: 2,
        config: { breakdownType: 'path', limit: 6 },
      }),
      createWidgetInstance('donut_chart', {
        id: 'ecom-devices',
        title: 'Shopper Devices',
        subtitle: 'Device breakdown',
        colSpan: 1,
        config: { breakdownType: 'device', limit: 4 },
      }),
      createWidgetInstance('kpi_card', {
        id: 'ecom-visits',
        title: 'Storefront Visits',
        subtitle: 'Total shopping sessions',
        colSpan: 1,
        config: { metric: 'visits', showComparison: true },
      }),
    ],
  },
  {
    id: 'blank-custom',
    title: 'Blank Custom Dashboard',
    description: 'Clean starting canvas ready for custom widget selection.',
    badge: 'Custom',
    widgets: [],
  },
];

export function getDashboardTemplate(id: string): DashboardTemplate {
  return DASHBOARD_TEMPLATES.find(t => t.id === id) || DASHBOARD_TEMPLATES[0];
}
