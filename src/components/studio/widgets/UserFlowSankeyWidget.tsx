'use client';

import Link from '@/components/common/Link';
import { useMasterGraphQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

const FLOW_COLORS = ['#3b82f6', '#38bdf8', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'];

function shortLabel(path: string): string {
  if (!path || path === '/') return '/';
  return path.length > 24 ? `${path.slice(0, 22)}..` : path;
}

export function UserFlowSankeyWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const limit = widget.config?.limit || 8;
  const { data, isLoading, error } = useMasterGraphQuery({ websiteId });

  const edges = [...(data?.graph?.edges || [])]
    .sort((a, b) => (b.data?.transitionCount || 0) - (a.data?.transitionCount || 0))
    .slice(0, limit);

  const nodeLabelMap = new Map<string, string>();
  for (const n of data?.graph?.nodes || []) {
    nodeLabelMap.set(n.id, n.data?.label || n.id);
  }

  const maxCount = Math.max(1, ...edges.map(e => e.data?.transitionCount || 1));

  // Build ordered unique left (sources) and right (targets)
  const sources = Array.from(new Set(edges.map(e => e.source)));
  const targets = Array.from(new Set(edges.map(e => e.target)));

  const svgW = 540;
  const svgH = Math.max(190, Math.max(sources.length, targets.length) * 34 + 24);
  const leftX = 16;
  const nodeW = 148;
  const rightX = svgW - nodeW - 16;

  const srcY = new Map<string, number>();
  sources.forEach((s, idx) => {
    const step = (svgH - 24) / Math.max(1, sources.length);
    srcY.set(s, 14 + idx * step + step / 2);
  });

  const tgtY = new Map<string, number>();
  targets.forEach((t, idx) => {
    const step = (svgH - 24) / Math.max(1, targets.length);
    tgtY.set(t, 14 + idx * step + step / 2);
  });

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
      isEmpty={!isLoading && !error && edges.length === 0}
      emptyMessage="No navigation transitions recorded yet for this range."
      headerRight={
        <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
          <Link href={`/websites/${websiteId}/user-journey`}>Journeys</Link>
          <Link href={`/websites/${websiteId}/master-graph`}>Master Graph &rarr;</Link>
        </div>
      }
      {...cardProps}
    >
      <div data-test="studio-user-flow-sankey" style={{ width: '100%' }}>
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label="User Flow Sankey Diagram"
          style={{ width: '100%', height: 220 }}
        >
          {/* Ribbons */}
          {edges.map((edge, idx) => {
            const y1 = srcY.get(edge.source) ?? svgH / 2;
            const y2 = tgtY.get(edge.target) ?? svgH / 2;
            const x1 = leftX + nodeW;
            const x2 = rightX;
            const cx1 = x1 + (x2 - x1) * 0.45;
            const cx2 = x2 - (x2 - x1) * 0.45;
            const count = edge.data?.transitionCount || 1;
            const strokeW = Math.max(2, (count / maxCount) * 14);
            const color = FLOW_COLORS[idx % FLOW_COLORS.length];
            const srcName = nodeLabelMap.get(edge.source) || edge.source;
            const tgtName = nodeLabelMap.get(edge.target) || edge.target;

            return (
              <path
                key={edge.id}
                d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={color}
                strokeWidth={strokeW}
                strokeOpacity={0.35}
                strokeLinecap="round"
              >
                <title>{`${srcName} -> ${tgtName}: ${count} transitions`}</title>
              </path>
            );
          })}

          {/* Source nodes */}
          {sources.map((s, idx) => {
            const y = (srcY.get(s) ?? 20) - 12;
            const label = shortLabel(nodeLabelMap.get(s) || s);
            return (
              <g key={`src-${s}`}>
                <rect
                  x={leftX}
                  y={y}
                  width={nodeW}
                  height={24}
                  rx={6}
                  fill="var(--zen-surface-sunken, #eef2f8)"
                  stroke={FLOW_COLORS[idx % FLOW_COLORS.length]}
                  strokeWidth={1.2}
                />
                <text x={leftX + 8} y={y + 15} fontSize={11} fill="var(--zen-fg, #0f172a)">
                  {label}
                </text>
              </g>
            );
          })}

          {/* Target nodes */}
          {targets.map((t, idx) => {
            const y = (tgtY.get(t) ?? 20) - 12;
            const label = shortLabel(nodeLabelMap.get(t) || t);
            return (
              <g key={`tgt-${t}`}>
                <rect
                  x={rightX}
                  y={y}
                  width={nodeW}
                  height={24}
                  rx={6}
                  fill="var(--zen-surface-sunken, #eef2f8)"
                  stroke={FLOW_COLORS[(idx + 2) % FLOW_COLORS.length]}
                  strokeWidth={1.2}
                />
                <text x={rightX + 8} y={y + 15} fontSize={11} fill="var(--zen-fg, #0f172a)">
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </WidgetCard>
  );
}
