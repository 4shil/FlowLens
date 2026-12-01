'use client';

import { useWebsiteStatsQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

function formatMetricValue(metric: string, val: number): string {
  if (metric === 'totaltime') {
    const mins = Math.floor(val / 60);
    const secs = Math.round(val % 60);
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  }
  return val.toLocaleString();
}

export function KpiWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const metric = widget.config?.metric || 'visitors';
  const { data, isLoading, error } = useWebsiteStatsQuery({ websiteId });

  const value = data ? (data[metric] ?? 0) : 0;
  const prev = data?.comparison ? (data.comparison[metric] ?? 0) : 0;
  const delta = prev > 0 ? Math.round(((value - prev) / prev) * 100) : null;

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
      isEmpty={!isLoading && !error && !data}
      {...cardProps}
    >
      <div className={styles.kpiBig}>{formatMetricValue(metric, value)}</div>
      {widget.config?.showComparison !== false && delta !== null && (
        <div className={styles.kpiDelta} style={{ color: delta >= 0 ? '#16a34a' : '#dc2626' }}>
          {delta >= 0 ? `+${delta}%` : `${delta}%`} vs previous period
        </div>
      )}
    </WidgetCard>
  );
}
