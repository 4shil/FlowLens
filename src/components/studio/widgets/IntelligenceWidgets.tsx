'use client';

import { useEffect, useState } from 'react';
import Link from '@/components/common/Link';
import {
  useAnomaliesQuery,
  useApi,
  useMasterGraphQuery,
  useWebsiteMetricsQuery,
  useWebsiteSessionsQuery,
} from '@/components/hooks';
import { FeatureImportanceChart } from '@/components/intelligence/FeatureImportanceChart';
import { AiVisualizationRenderer } from '@/components/ai/AiVisualizationRenderer';
import { PcaClusterScatter } from '@/components/intelligence/PcaClusterScatter';
import { PredictiveNavigationTree } from '@/components/intelligence/PredictiveNavigationTree';
import { TrafficForecastChart } from '@/components/intelligence/TrafficForecastChart';
import { UxFrictionHeatmap } from '@/components/intelligence/UxFrictionHeatmap';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

function useMlOverviewSnapshot(websiteId: string) {
  const api = useApi();
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    if (!websiteId || !api?.get) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const now = Date.now();
    const startAt = now - 30 * 24 * 60 * 60 * 1000;
    api
      .get(`/websites/${websiteId}/ml/overview`, { startAt, endAt: now })
      .then((res: any) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, websiteId]);

  return { data, isLoading, error };
}

export function IntelligenceWidgets({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);

  if (widget.type === 'anomaly_summary') {
    return (
      <AnomalySummaryInner websiteId={websiteId} widget={widget} def={def} cardProps={cardProps} />
    );
  }
  if (widget.type === 'journey_preview') {
    return (
      <JourneyPreviewInner websiteId={websiteId} widget={widget} def={def} cardProps={cardProps} />
    );
  }
  if (widget.type === 'master_graph_preview') {
    return (
      <MasterGraphPreviewInner
        websiteId={websiteId}
        widget={widget}
        def={def}
        cardProps={cardProps}
      />
    );
  }
  if (widget.type === 'funnel_widget') {
    return (
      <FunnelWidgetInner websiteId={websiteId} widget={widget} def={def} cardProps={cardProps} />
    );
  }
  if (widget.type === 'ai_custom_chart') {
    return (
      <WidgetCard
        id={widget.id}
        title={widget.title}
        subtitle={widget.subtitle}
        colSpan={widget.colSpan}
        rowSpan={widget.rowSpan}
        minColSpan={def.minColSpan}
        maxColSpan={def.maxColSpan}
        headerRight={
          <Link href={`/websites/${websiteId}/ai/ask`} style={{ fontSize: 12 }}>
            Ask AI &rarr;
          </Link>
        }
        {...cardProps}
      >
        {widget.config?.customChart ? (
          <AiVisualizationRenderer spec={widget.config.customChart} compact />
        ) : (
          <div className={styles.widgetSubtitle}>
            Save an AI-generated visualization from Ask FlowLens to display it here.
          </div>
        )}
      </WidgetCard>
    );
  }
  return (
    <MlStudioVisualWidget websiteId={websiteId} widget={widget} def={def} cardProps={cardProps} />
  );
}

function AnomalySummaryInner({
  websiteId,
  widget,
  def,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const { data, isLoading, error } = useAnomaliesQuery({ websiteId });
  const summary = data?.summary;
  const modelStatus = data?.modelStatus;

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && !summary}
      headerRight={
        <Link href={`/websites/${websiteId}/anomalies`} style={{ fontSize: 12 }}>
          Open &rarr;
        </Link>
      }
      {...cardProps}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <div>
          <div className={styles.widgetSubtitle}>Analyzed</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{summary?.totalAnalyzed ?? 0}</div>
        </div>
        <div>
          <div className={styles.widgetSubtitle}>Unusual</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#f97316' }}>
            {summary?.unusualCount ?? 0}
          </div>
        </div>
        <div>
          <div className={styles.widgetSubtitle}>Rate</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{summary?.anomalyPercentage ?? 0}%</div>
        </div>
      </div>
      <div className={styles.widgetSubtitle} style={{ marginTop: 10 }}>
        Model: <strong>{modelStatus?.model_version || modelStatus?.status || 'untrained'}</strong>
        {modelStatus?.is_preliminary ? ' (preliminary)' : ''}
      </div>
    </WidgetCard>
  );
}

function JourneyPreviewInner({
  websiteId,
  widget,
  def,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const limit = widget.config?.limit || 4;
  const { data, isLoading, error } = useWebsiteSessionsQuery(websiteId, { pageSize: limit });
  const sessions = (data?.data || []).slice(0, limit);

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && sessions.length === 0}
      headerRight={
        <Link href={`/websites/${websiteId}/user-journey`} style={{ fontSize: 12 }}>
          Explorer &rarr;
        </Link>
      }
      {...cardProps}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sessions.map((s: any) => (
          <Link
            key={s.id}
            href={`/websites/${websiteId}/user-journey?session=${s.id}`}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: 8,
              background: 'var(--zen-surface-sunken)',
              fontSize: 12,
              textDecoration: 'none',
            }}
          >
            <span>Session {String(s.id).slice(0, 8)}</span>
            <span>
              {s.views ?? 0} views &bull; {s.browser || 'Browser'}
            </span>
          </Link>
        ))}
      </div>
    </WidgetCard>
  );
}

function MasterGraphPreviewInner({
  websiteId,
  widget,
  def,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const { data, isLoading, error } = useMasterGraphQuery({ websiteId });
  const summary = data?.graph?.summary;
  const nodeCount = data?.graph?.nodes?.length ?? 0;
  const edgeCount = data?.graph?.edges?.length ?? 0;
  const insights = (data?.insights || []).slice(0, 2);

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && !summary}
      headerRight={
        <Link href={`/websites/${websiteId}/master-graph`} style={{ fontSize: 12 }}>
          Open Graph &rarr;
        </Link>
      }
      {...cardProps}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <div>
          <div className={styles.widgetSubtitle}>Sessions</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{summary?.totalSessions ?? 0}</div>
        </div>
        <div>
          <div className={styles.widgetSubtitle}>Pages</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{nodeCount}</div>
        </div>
        <div>
          <div className={styles.widgetSubtitle}>Transitions</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{edgeCount}</div>
        </div>
      </div>
      {insights.length > 0 && (
        <ul
          style={{
            margin: '10px 0 0',
            paddingLeft: 16,
            fontSize: 12,
            color: 'var(--zen-fg-muted)',
          }}
        >
          {insights.map((ins: any, idx: number) => (
            <li key={idx}>{ins.summary || ins.title}</li>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}

function FunnelWidgetInner({
  websiteId,
  widget,
  def,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const steps = widget.config?.funnelSteps || [
    '/demo-store',
    '/demo-store/catalog',
    '/demo-store/cart',
    '/demo-store/checkout',
    '/demo-store/order-confirmation',
  ];
  const { data, isLoading, error } = useWebsiteMetricsQuery(websiteId, {
    type: 'path',
    limit: 50,
  });

  const rows = data || [];
  const counts = steps.map(step => {
    const exact = rows.find(r => r.x === step);
    const prefix = rows
      .filter(r => r.x === step || r.x.startsWith(`${step}?`) || r.x.startsWith(`${step}/`))
      .reduce((sum, r) => sum + r.y, 0);
    return { step, count: exact ? exact.y : prefix };
  });
  const topCount = Math.max(1, counts[0]?.count || 0, ...counts.map(c => c.count));

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && rows.length === 0}
      {...cardProps}
    >
      <div>
        {counts.map(c => {
          const pct = Math.round((c.count / topCount) * 100);
          return (
            <div key={c.step} className={styles.barRow}>
              <span
                style={{
                  width: '44%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={c.step}
              >
                {c.step}
              </span>
              <div className={styles.barTrack}>
                <div className={styles.barFill} style={{ width: `${pct}%` }} />
              </div>
              <strong style={{ minWidth: 52, textAlign: 'right' }}>
                {c.count} ({pct}%)
              </strong>
            </div>
          );
        })}
      </div>
    </WidgetCard>
  );
}

function MlStudioVisualWidget({
  websiteId,
  widget,
  def,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const { data, isLoading, error } = useMlOverviewSnapshot(websiteId);

  const linkTarget = (() => {
    switch (widget.type) {
      case 'pca_cluster_scatter':
        return `/websites/${websiteId}/intelligence/clusters`;
      case 'predictive_navigation_tree':
        return `/websites/${websiteId}/intelligence/predictor`;
      case 'ux_friction_heatmap':
        return `/websites/${websiteId}/intelligence/friction`;
      case 'conversion_probability_chart':
      case 'feature_importance_chart':
        return `/websites/${websiteId}/intelligence/conversion`;
      case 'traffic_forecast_chart':
        return `/websites/${websiteId}/intelligence/forecasting`;
      case 'anomaly_distribution':
        return `/websites/${websiteId}/anomalies`;
      case 'model_evaluation_chart':
        return `/websites/${websiteId}/intelligence/models`;
      default:
        return `/websites/${websiteId}/intelligence`;
    }
  })();

  const renderBody = () => {
    if (!data) return null;

    switch (widget.type) {
      case 'pca_cluster_scatter':
        return (
          <PcaClusterScatter
            points={data?.clustering?.points || []}
            profiles={data?.clustering?.profiles || []}
            explainedVariance={data?.clustering?.explainedVariance || []}
            websiteId={websiteId}
            height={220}
          />
        );
      case 'predictive_navigation_tree':
        return (
          <PredictiveNavigationTree
            transitionProbs={data?.navigation?.transitionProbs || {}}
            topNodes={data?.navigation?.topNodes || []}
          />
        );
      case 'ux_friction_heatmap':
        return <UxFrictionHeatmap pages={(data?.friction?.pages || []).slice(0, 6)} />;
      case 'traffic_forecast_chart':
        return (
          <TrafficForecastChart
            historical={data?.forecasting?.historical || []}
            forecast={data?.forecasting?.forecast || []}
            height={220}
          />
        );
      case 'feature_importance_chart':
        return (
          <FeatureImportanceChart
            items={data?.conversion?.featureImportances || []}
            limit={widget.config?.limit || 8}
          />
        );
      case 'anomaly_distribution': {
        const dist: Array<{ bucket: string; count: number }> =
          data?.anomalies?.summary?.scoreDistribution || [];
        const maxCount = Math.max(1, ...dist.map(d => d.count));
        if (!dist.length) {
          return <div className={styles.widgetSubtitle}>No analyzed anomaly distribution yet.</div>;
        }
        return (
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 120, paddingTop: 12 }}>
            {dist.map(d => {
              const pct = Math.max(6, Math.round((d.count / maxCount) * 100));
              const isHigh = d.bucket.startsWith('0.6') || d.bucket.startsWith('0.8');
              return (
                <div
                  key={d.bucket}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}
                >
                  <span style={{ fontSize: 11, fontWeight: 600 }}>{d.count}</span>
                  <div
                    style={{
                      width: '100%',
                      height: `${pct}%`,
                      borderRadius: 6,
                      background: isHigh ? '#f97316' : '#38bdf8',
                    }}
                  />
                  <span style={{ fontSize: 10, color: 'var(--zen-fg-muted)' }}>{d.bucket}</span>
                </div>
              );
            })}
          </div>
        );
      }
      case 'conversion_probability_chart': {
        const preds: Array<{ session_id: string; conversion_probability: number }> =
          data?.conversion?.sessionPredictions || [];
        if (!preds.length) {
          return (
            <div className={styles.widgetSubtitle}>
              Configure goals and train Random Forest to inspect conversion probabilities.
            </div>
          );
        }
        const buckets = [
          { label: '0-25%', min: 0, max: 0.25, count: 0 },
          { label: '25-50%', min: 0.25, max: 0.5, count: 0 },
          { label: '50-75%', min: 0.5, max: 0.75, count: 0 },
          { label: '75-100%', min: 0.75, max: 1.01, count: 0 },
        ];
        for (const p of preds) {
          const b = buckets.find(
            item => p.conversion_probability >= item.min && p.conversion_probability < item.max,
          );
          if (b) b.count++;
        }
        const maxC = Math.max(1, ...buckets.map(b => b.count));
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {buckets.map(b => (
              <div key={b.label} className={styles.barRow}>
                <span style={{ width: 64 }}>{b.label}</span>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${Math.round((b.count / maxC) * 100)}%` }}
                  />
                </div>
                <strong>{b.count}</strong>
              </div>
            ))}
          </div>
        );
      }
      case 'model_evaluation_chart': {
        const models: Array<Record<string, any>> = data?.models || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {models.map(m => (
              <div
                key={m.model_type}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  padding: '5px 8px',
                  borderRadius: 6,
                  background: 'var(--zen-surface-sunken)',
                }}
              >
                <span>{m.display_name}</span>
                <strong style={{ color: m.status === 'trained' ? '#10b981' : 'var(--zen-fg-muted)' }}>
                  {m.status === 'trained' ? `${m.model_version} (${m.sample_count})` : m.status}
                </strong>
              </div>
            ))}
          </div>
        );
      }
      case 'behavioral_health_card': {
        const health = data?.health;
        return (
          <div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {health?.score != null ? `${health.score}/100` : '—'}
            </div>
            <div className={styles.widgetSubtitle}>{health?.formula}</div>
          </div>
        );
      }
      case 'behavioral_findings_feed': {
        const findings: Array<Record<string, any>> = (data?.findings || []).slice(
          0,
          widget.config?.limit || 4,
        );
        if (!findings.length) {
          return <div className={styles.widgetSubtitle}>No explainable findings available yet.</div>;
        }
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {findings.map(f => (
              <div
                key={f.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'var(--zen-surface-sunken)',
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <strong>{f.title}</strong>
                  <span style={{ color: 'var(--zen-primary)', fontWeight: 600 }}>
                    {f.scoreOrProbability}
                  </span>
                </div>
                <div className={styles.widgetSubtitle}>{f.description}</div>
              </div>
            ))}
          </div>
        );
      }
      default:
        return null;
    }
  };

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      headerRight={
        <Link href={linkTarget} style={{ fontSize: 12 }}>
          Open &rarr;
        </Link>
      }
      {...cardProps}
    >
      {renderBody()}
    </WidgetCard>
  );
}
