'use client';

import Link from '@/components/common/Link';
import {
  useAnomaliesQuery,
  useMasterGraphQuery,
  useWebsiteMetricsQuery,
  useWebsiteSessionsQuery,
} from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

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
  return (
    <FunnelWidgetInner websiteId={websiteId} widget={widget} def={def} cardProps={cardProps} />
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
