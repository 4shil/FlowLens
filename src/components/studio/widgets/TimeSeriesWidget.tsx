'use client';

import { useWebsitePageviewsQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

export function TimeSeriesWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const { data, isLoading, error } = useWebsitePageviewsQuery({ websiteId });
  const points = data?.pageviews || [];
  const maxY = Math.max(1, ...points.map(p => p.y));

  const w = 480;
  const h = 120;
  const pad = 10;

  const coords = points.map((p, i) => {
    const x = points.length <= 1 ? w / 2 : pad + (i / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - (p.y / maxY) * (h - pad * 2);
    return { x, y, label: p.x, value: p.y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`).join(' ');
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x},${h - pad} L${coords[0].x},${h - pad} Z`
      : '';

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
      isEmpty={!isLoading && !error && points.length === 0}
      {...cardProps}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={widget.title}
        style={{ width: '100%', height: 120, overflow: 'visible' }}
      >
        {widget.type === 'bar_chart' ? (
          coords.map((c, i) => {
            const barW = Math.max(6, (w - pad * 2) / Math.max(1, coords.length) - 4);
            const barH = Math.max(2, h - pad - c.y);
            return (
              <rect
                key={`${c.label}-${i}`}
                x={c.x - barW / 2}
                y={c.y}
                width={barW}
                height={barH}
                rx={3}
                fill="var(--zen-primary, #2563eb)"
                opacity={0.88}
              >
                <title>{`${c.label}: ${c.value}`}</title>
              </rect>
            );
          })
        ) : (
          <>
            {widget.type === 'area_chart' && areaPath && (
              <path d={areaPath} fill="var(--zen-primary, #2563eb)" opacity={0.14} />
            )}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--zen-primary, #2563eb)"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {coords.map((c, i) => (
              <circle
                key={`${c.label}-${i}`}
                cx={c.x}
                cy={c.y}
                r={3}
                fill="var(--zen-primary, #2563eb)"
              >
                <title>{`${c.label}: ${c.value}`}</title>
              </circle>
            ))}
          </>
        )}
      </svg>
    </WidgetCard>
  );
}
