'use client';

import { useWebsiteMetricsQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

const DONUT_COLORS = ['#2563eb', '#38bdf8', '#10b981', '#f59e0b', '#a855f7'];

export function BreakdownWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const metricType =
    widget.config?.breakdownType ||
    (widget.type === 'top_pages'
      ? 'path'
      : widget.type === 'traffic_sources'
        ? 'referrer'
        : widget.type === 'device_browser_split'
          ? 'browser'
          : 'device');
  const limit = widget.config?.limit || 6;

  const { data, isLoading, error } = useWebsiteMetricsQuery(websiteId, {
    type: metricType,
    limit,
  });

  const rows = (data || []).slice(0, limit);
  const total = rows.reduce((sum, item) => sum + item.y, 0);
  const max = Math.max(1, ...rows.map(r => r.y));

  if (widget.type === 'donut_chart') {
    const r = 36;
    const circ = 2 * Math.PI * r;
    let offset = 0;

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={widget.title}>
            {rows.map((item, idx) => {
              const frac = total > 0 ? item.y / total : 0;
              const dash = frac * circ;
              const seg = (
                <circle
                  key={`${item.x}-${idx}`}
                  cx="46"
                  cy="46"
                  r={r}
                  fill="none"
                  stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                  strokeWidth="12"
                  strokeDasharray={`${dash} ${circ - dash}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 46 46)"
                />
              );
              offset += dash;
              return seg;
            })}
          </svg>
          <div style={{ flex: 1, fontSize: 12 }}>
            {rows.map((item, idx) => (
              <div
                key={`${item.x}-${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 4,
                  gap: 8,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: DONUT_COLORS[idx % DONUT_COLORS.length],
                    }}
                  />
                  <span>{item.x || '(direct)'}</span>
                </span>
                <strong>{item.y}</strong>
              </div>
            ))}
          </div>
        </div>
      </WidgetCard>
    );
  }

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
        {rows.map((item, idx) => (
          <div key={`${item.x}-${idx}`} className={styles.barRow}>
            <span
              style={{
                width: '42%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={item.x || '(direct)'}
            >
              {item.x || '(direct)'}
            </span>
            <div className={styles.barTrack}>
              <div
                className={styles.barFill}
                style={{ width: `${Math.round((item.y / max) * 100)}%` }}
              />
            </div>
            <strong style={{ minWidth: 36, textAlign: 'right' }}>{item.y}</strong>
          </div>
        ))}
      </div>
    </WidgetCard>
  );
}
