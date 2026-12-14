import { z } from 'zod';
import { sanitizeUntrustedText } from './sanitize';

export const ALLOWED_AI_CHART_KINDS = [
  'line_chart',
  'bar_chart',
  'scatter_plot',
  'cluster_distribution',
  'conversion_funnel',
  'navigation_graph',
  'forecast_comparison',
  'anomaly_distribution',
  'summary_table',
] as const;

export type AiChartKind = (typeof ALLOWED_AI_CHART_KINDS)[number];

export const aiChartPointSchema = z.object({
  x: z.union([z.string().max(120), z.number().finite()]),
  y: z.number().finite(),
  y2: z.number().finite().optional(),
  label: z.string().max(120).optional(),
  cluster: z.union([z.string().max(60), z.number().int()]).optional(),
});

export const aiChartSeriesSchema = z.object({
  name: z.string().min(1).max(80),
  data: z.array(aiChartPointSchema).max(60),
});

export const aiNavLinkSchema = z.object({
  source: z.string().min(1).max(120),
  target: z.string().min(1).max(120),
  value: z.number().finite().min(0),
});

export const aiVisualizationSpecSchema = z.object({
  id: z.string().max(80).optional(),
  kind: z.enum(ALLOWED_AI_CHART_KINDS),
  title: z.string().min(1).max(140),
  subtitle: z.string().max(220).optional(),
  xLabel: z.string().max(80).optional(),
  yLabel: z.string().max(80).optional(),
  series: z.array(aiChartSeriesSchema).max(8).optional(),
  columns: z.array(z.string().max(80)).max(10).optional(),
  rows: z.array(z.array(z.union([z.string().max(140), z.number().finite(), z.null()])).max(10)).max(40).optional(),
  links: z.array(aiNavLinkSchema).max(25).optional(),
  sourceModel: z.string().max(100).optional(),
});

export type AiVisualizationSpec = z.infer<typeof aiVisualizationSpecSchema>;

/** Sanitize and validate an arbitrary JSON candidate against the strict AI chart allowlist. */
export function validateAiVisualization(candidate: unknown): AiVisualizationSpec | null {
  const parsed = aiVisualizationSpecSchema.safeParse(candidate);
  if (!parsed.success) return null;
  const v = parsed.data;
  return {
    ...v,
    id: v.id || `viz-${Math.random().toString(36).slice(2, 8)}`,
    title: sanitizeUntrustedText(v.title, 140),
    subtitle: v.subtitle ? sanitizeUntrustedText(v.subtitle, 220) : undefined,
    xLabel: v.xLabel ? sanitizeUntrustedText(v.xLabel, 80) : undefined,
    yLabel: v.yLabel ? sanitizeUntrustedText(v.yLabel, 80) : undefined,
    sourceModel: v.sourceModel ? sanitizeUntrustedText(v.sourceModel, 100) : undefined,
    series: v.series?.map(s => ({
      name: sanitizeUntrustedText(s.name, 80),
      data: s.data.map(pt => ({
        ...pt,
        x: typeof pt.x === 'string' ? sanitizeUntrustedText(pt.x, 100) : pt.x,
        label: pt.label ? sanitizeUntrustedText(pt.label, 120) : undefined,
      })),
    })),
    columns: v.columns?.map(c => sanitizeUntrustedText(c, 80)),
    rows: v.rows?.map(r =>
      r.map(cell => (typeof cell === 'string' ? sanitizeUntrustedText(cell, 140) : cell)),
    ),
    links: v.links?.map(l => ({
      source: sanitizeUntrustedText(l.source, 100),
      target: sanitizeUntrustedText(l.target, 100),
      value: l.value,
    })),
  };
}

/**
 * Extracts ```flowlens_chart ... ``` blocks from LLM Markdown output, returning clean display
 * markdown alongside strictly Zod-validated visualization specs. Invalid or unsupported specs are dropped.
 */
export function extractAiVisualizationsFromMarkdown(rawText: string): {
  cleanMarkdown: string;
  visualizations: AiVisualizationSpec[];
} {
  const visualizations: AiVisualizationSpec[] = [];
  const blockRe = /```flowlens_chart\s*\n([\s\S]*?)```/gi;
  const cleanMarkdown = String(rawText || '')
    .replace(blockRe, (_match, jsonBody) => {
      try {
        const parsed = JSON.parse(String(jsonBody).trim());
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          const valid = validateAiVisualization(item);
          if (valid && visualizations.length < 4) {
            visualizations.push(valid);
          }
        }
      } catch {
        // Silently drop malformed JSON chart blocks without executing anything
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanMarkdown, visualizations };
}

/**
 * Deterministically derives truthful, schema-valid charts directly from executed ML/analytics tool outputs
 * so quantitative visualizations always reflect real data rather than LLM-invented numbers.
 */
export function buildVisualizationsFromToolResults(
  toolResults: Array<{ tool: string; ok: boolean; data: Record<string, any> }>,
): AiVisualizationSpec[] {
  const specs: AiVisualizationSpec[] = [];

  for (const res of toolResults) {
    if (!res.ok || !res.data || res.data.status === 'insufficient_data') continue;

    if (res.tool === 'get_ux_friction' && Array.isArray(res.data.worstPages) && res.data.worstPages.length > 0) {
      specs.push({
        id: 'viz-ux-friction-bars',
        kind: 'bar_chart',
        title: 'UX Friction Score by Page',
        subtitle: 'Observed friction indicators (0–100)',
        xLabel: 'Page',
        yLabel: 'Friction Index',
        sourceModel: res.data.modelVersion || 'UX Friction Scorer',
        series: [
          {
            name: 'Friction Score',
            data: res.data.worstPages.slice(0, 8).map((p: any) => ({
              x: sanitizeUntrustedText(p.page || '/', 40),
              y: Number(p.friction_score || 0),
              label: `${p.severity || ''} (${p.loop_hits || 0} loops, ${p.error_hits || 0} errors)`,
            })),
          },
        ],
      });
    } else if (
      res.tool === 'get_behavioral_clusters' &&
      Array.isArray(res.data.profiles) &&
      res.data.profiles.length > 0
    ) {
      specs.push({
        id: 'viz-cluster-dist',
        kind: 'cluster_distribution',
        title: 'Visitor Behavioural Cluster Distribution',
        subtitle: `Silhouette ${res.data.metrics?.silhouette_score ?? 'N/A'} | Stability ARI ${res.data.metrics?.stability_ari ?? 'N/A'}`,
        sourceModel: res.data.modelVersion || 'K-Means + PCA',
        series: [
          {
            name: 'Sessions (%)',
            data: res.data.profiles.map((p: any) => ({
              x: sanitizeUntrustedText(p.label || `Cluster ${p.cluster_id}`, 36),
              y: Number(p.share_pct ?? p.size ?? 0),
              label: `${p.size || 0} sessions`,
            })),
          },
        ],
      });
    } else if (
      res.tool === 'get_traffic_forecast' &&
      Array.isArray(res.data.forecast) &&
      res.data.forecast.length > 0
    ) {
      const hist = (res.data.recentHistorical || []).slice(-10).map((h: any) => ({
        x: String(h.timestamp || '').slice(0, 13),
        y: Number(h.actual ?? 0),
        y2: Number(h.fitted ?? 0),
        label: h.is_deviation ? 'Deviation flagged' : 'Historical',
      }));
      const fut = (res.data.forecast || []).slice(0, 10).map((f: any) => ({
        x: String(f.timestamp || '').slice(0, 13),
        y: Number(f.predicted ?? 0),
        y2: Number(f.upper_95 ?? f.predicted ?? 0),
        label: `80%: [${Math.round(f.lower_80 ?? 0)}, ${Math.round(f.upper_80 ?? 0)}]`,
      }));
      specs.push({
        id: 'viz-traffic-forecast',
        kind: 'forecast_comparison',
        title: 'Traffic History vs Holt-Winters Forecast',
        subtitle: `${res.data.method || 'Holt-Winters'} (${res.data.granularity || 'auto'})`,
        sourceModel: res.data.modelVersion || 'Holt-Winters',
        series: [
          { name: 'Historical Actual', data: hist },
          { name: 'Forecast Predicted', data: fut },
        ],
      });
    } else if (
      res.tool === 'get_anomalies' &&
      Array.isArray(res.data.sessions) &&
      res.data.sessions.length > 0
    ) {
      const bins = [0, 0, 0, 0, 0];
      for (const s of res.data.sessions) {
        const idx = Math.min(4, Math.max(0, Math.floor(Number(s.score || 0) * 5)));
        bins[idx] += 1;
      }
      specs.push({
        id: 'viz-anomaly-dist',
        kind: 'anomaly_distribution',
        title: 'Session Anomaly Score Distribution',
        subtitle: `${res.data.summary?.unusualCount ?? 0} unusual of ${res.data.summary?.totalAnalyzed ?? 0} analyzed`,
        sourceModel: 'Isolation Forest',
        series: [
          {
            name: 'Sessions',
            data: [
              { x: '0.0-0.2', y: bins[0] },
              { x: '0.2-0.4', y: bins[1] },
              { x: '0.4-0.6', y: bins[2] },
              { x: '0.6-0.8', y: bins[3] },
              { x: '0.8-1.0', y: bins[4] },
            ],
          },
        ],
      });
    } else if (
      res.tool === 'get_conversion_insights' &&
      Array.isArray(res.data.featureImportances) &&
      res.data.featureImportances.length > 0
    ) {
      specs.push({
        id: 'viz-conversion-drivers',
        kind: 'bar_chart',
        title: 'Pre-Conversion Feature Importances',
        subtitle: `ROC-AUC ${res.data.metrics?.roc_auc ?? 'N/A'} | Brier ${res.data.metrics?.brier_score ?? 'N/A'}`,
        sourceModel: res.data.modelVersion || 'Random Forest',
        series: [
          {
            name: 'Importance',
            data: res.data.featureImportances.slice(0, 8).map((f: any) => ({
              x: sanitizeUntrustedText(f.feature, 36),
              y: Math.round(Number(f.importance || 0) * 1000) / 10,
              label: `${f.direction || ''}`,
            })),
          },
        ],
      });
    } else if (res.tool === 'get_funnel_stats' && Array.isArray(res.data.steps) && res.data.steps.length > 0) {
      specs.push({
        id: 'viz-conversion-funnel',
        kind: 'conversion_funnel',
        title: 'Visitor Conversion Funnel',
        subtitle: `${res.data.windowMinutes ?? 60}-minute window`,
        sourceModel: 'Umami Funnel Query',
        series: [
          {
            name: 'Visitors',
            data: res.data.steps.map((st: any) => ({
              x: sanitizeUntrustedText(st.value || '', 40),
              y: Number(st.visitors ?? 0),
              label: `${Math.round(Number(st.remaining ?? 0) * 100)}% remaining`,
            })),
          },
        ],
      });
    } else if (
      (res.tool === 'get_master_graph_summary' && Array.isArray(res.data.topEdges) && res.data.topEdges.length > 0) ||
      (res.tool === 'get_navigation_predictions' && Array.isArray(res.data.topNodes) && res.data.topNodes.length > 0)
    ) {
      const links =
        res.tool === 'get_master_graph_summary'
          ? res.data.topEdges.slice(0, 10).map((e: any) => ({
              source: sanitizeUntrustedText(e.source, 40),
              target: sanitizeUntrustedText(e.target, 40),
              value: Number(e.transitions || 0),
            }))
          : res.data.topNodes.slice(0, 4).flatMap((n: any) =>
              (n.predictions || []).slice(0, 3).map((p: any) => ({
                source: sanitizeUntrustedText(n.label || n.node_id, 40),
                target: sanitizeUntrustedText(p.target_label || p.target_node, 40),
                value: Math.round(Number(p.probability || 0) * 100),
              })),
            );
      if (links.length > 0) {
        specs.push({
          id: 'viz-nav-graph',
          kind: 'navigation_graph',
          title:
            res.tool === 'get_navigation_predictions'
              ? 'Predicted Next-Step Navigation Transitions'
              : 'Top Website Navigation Transitions',
          sourceModel: res.tool === 'get_navigation_predictions' ? 'Markov Chain' : 'DFG Master Graph',
          links,
        });
      }
    } else if (res.tool === 'get_website_summary' && Array.isArray(res.data.topPages) && res.data.topPages.length > 0) {
      specs.push({
        id: 'viz-top-pages',
        kind: 'bar_chart',
        title: 'Top Pages by Visitors',
        sourceModel: 'Umami Website Summary',
        series: [
          {
            name: 'Visitors',
            data: res.data.topPages.slice(0, 8).map((p: any) => ({
              x: sanitizeUntrustedText(p.x || '/', 36),
              y: Number(p.y || 0),
            })),
          },
        ],
      });
    } else if (res.tool === 'get_model_health' && Array.isArray(res.data.models)) {
      specs.push({
        id: 'viz-model-health-table',
        kind: 'summary_table',
        title: 'ML Model Health Summary',
        sourceModel: 'ML Registry',
        columns: ['Model', 'Status', 'Version', 'Samples', 'Preliminary'],
        rows: res.data.models.map((m: any) => [
          sanitizeUntrustedText(m.display_name || m.model_type, 40),
          sanitizeUntrustedText(m.status || 'untrained', 20),
          sanitizeUntrustedText(m.model_version || '—', 24),
          Number(m.sample_count || 0),
          m.is_preliminary ? 'Yes' : 'No',
        ]),
      });
    }

    if (specs.length >= 3) break;
  }

  return specs.slice(0, 3);
}
