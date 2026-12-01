'use client';

import { useWebsiteStatsQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

export function CompactKpiStripWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const { data, isLoading, error } = useWebsiteStatsQuery({ websiteId });

  const items = [
    {
      key: 'visitors',
      label: 'Visitors',
      value: data?.visitors ?? 0,
      prev: data?.comparison?.visitors ?? 0,
      accent: '#2563eb',
    },
    {
      key: 'visits',
      label: 'Sessions',
      value: data?.visits ?? 0,
      prev: data?.comparison?.visits ?? 0,
      accent: '#0ea5e9',
    },
    {
      key: 'pageviews',
      label: 'Pageviews',
      value: data?.pageviews ?? 0,
      prev: data?.comparison?.pageviews ?? 0,
      accent: '#10b981',
    },
  ];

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
      <div
        data-test="compact-kpi-strip"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 12,
        }}
      >
        {items.map(item => {
          const delta =
            item.prev > 0 ? Math.round(((item.value - item.prev) / item.prev) * 100) : null;
          return (
            <div
              key={item.key}
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                background: 'var(--zen-surface-sunken)',
                borderLeft: `3px solid ${item.accent}`,
              }}
            >
              <div className={styles.widgetSubtitle} style={{ marginTop: 0 }}>
                {item.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--zen-fg)' }}>
                  {item.value.toLocaleString()}
                </span>
                {widget.config?.showComparison !== false && delta !== null && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: delta >= 0 ? '#16a34a' : '#dc2626',
                    }}
                  >
                    {delta >= 0 ? `+${delta}%` : `${delta}%`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </WidgetCard>
  );
}
