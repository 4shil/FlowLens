'use client';

import { useMemo, useState } from 'react';
import Link from '@/components/common/Link';

export interface PcaClusterPoint {
  session_id: string;
  cluster_id: number;
  cluster_label: string;
  pca_x: number;
  pca_y: number;
  features?: Record<string, number>;
}

export interface PcaClusterCentroid {
  cluster_id: number;
  label: string;
  pca_centroid?: { x: number; y: number };
}

export const CLUSTER_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];

export function PcaClusterScatter({
  points,
  profiles,
  explainedVariance = [],
  selectedClusterId,
  onSelectCluster,
  websiteId,
  height = 320,
}: {
  points: PcaClusterPoint[];
  profiles: PcaClusterCentroid[];
  explainedVariance?: number[];
  selectedClusterId?: number | null;
  onSelectCluster?: (clusterId: number | null) => void;
  websiteId?: string;
  height?: number;
}) {
  const [hovered, setHovered] = useState<PcaClusterPoint | null>(null);

  const colorMap = useMemo(() => {
    const map = new Map<number, string>();
    profiles.forEach((p, idx) => {
      map.set(p.cluster_id, CLUSTER_COLORS[idx % CLUSTER_COLORS.length]);
    });
    return map;
  }, [profiles]);

  const bounds = useMemo(() => {
    if (!points.length) return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
    const xs = points.map(p => p.pca_x);
    const ys = points.map(p => p.pca_y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const padX = Math.max(0.4, (maxX - minX) * 0.12);
    const padY = Math.max(0.4, (maxY - minY) * 0.12);
    return {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padY,
      maxY: maxY + padY,
    };
  }, [points]);

  const width = 620;
  const padL = 46;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const scaleX = (x: number) =>
    padL + ((x - bounds.minX) / Math.max(1e-6, bounds.maxX - bounds.minX)) * plotW;
  const scaleY = (y: number) =>
    padT + (1 - (y - bounds.minY) / Math.max(1e-6, bounds.maxY - bounds.minY)) * plotH;

  const pc1Pct = explainedVariance[0] != null ? `${(explainedVariance[0] * 100).toFixed(1)}%` : null;
  const pc2Pct = explainedVariance[1] != null ? `${(explainedVariance[1] * 100).toFixed(1)}%` : null;

  if (!points.length) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--zen-fg-muted)',
          fontSize: 12,
        }}
        data-test="pca-scatter-empty"
      >
        Train K-Means clustering to render the 2D PCA behavioural map.
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%' }} data-test="pca-cluster-scatter">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="2D PCA Behavioral Cluster Scatter Plot"
        style={{ width: '100%', height: 'auto', maxHeight: height, display: 'block' }}
      >
        {/* Grid lines */}
        {[0.25, 0.5, 0.75].map(frac => (
          <g key={frac}>
            <line
              x1={padL}
              x2={width - padR}
              y1={padT + frac * plotH}
              y2={padT + frac * plotH}
              stroke="var(--zen-border)"
              strokeDasharray="3 3"
            />
            <line
              y1={padT}
              y2={height - padB}
              x1={padL + frac * plotW}
              x2={padL + frac * plotW}
              stroke="var(--zen-border)"
              strokeDasharray="3 3"
            />
          </g>
        ))}

        {/* Axes */}
        <line
          x1={padL}
          x2={width - padR}
          y1={height - padB}
          y2={height - padB}
          stroke="var(--fl-border-strong, var(--zen-border))"
        />
        <line
          x1={padL}
          x2={padL}
          y1={padT}
          y2={height - padB}
          stroke="var(--fl-border-strong, var(--zen-border))"
        />

        <text
          x={padL + plotW / 2}
          y={height - 8}
          textAnchor="middle"
          fontSize="11"
          fill="var(--zen-fg-muted)"
        >
          {pc1Pct ? `Principal Component 1 (${pc1Pct} var.)` : 'Principal Component 1'}
        </text>
        <text
          x={14}
          y={padT + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fill="var(--zen-fg-muted)"
          transform={`rotate(-90 14 ${padT + plotH / 2})`}
        >
          {pc2Pct ? `PC2 (${pc2Pct})` : 'PC2'}
        </text>

        {/* Session points */}
        {points.map(pt => {
          const cx = scaleX(pt.pca_x);
          const cy = scaleY(pt.pca_y);
          const color = colorMap.get(pt.cluster_id) || CLUSTER_COLORS[0];
          const dimmed = selectedClusterId != null && pt.cluster_id !== selectedClusterId;
          const isHover = hovered?.session_id === pt.session_id;

          return (
            <circle
              key={pt.session_id}
              cx={cx}
              cy={cy}
              r={isHover ? 6.5 : 4.2}
              fill={color}
              fillOpacity={dimmed ? 0.18 : 0.78}
              stroke={isHover ? 'var(--zen-fg)' : '#ffffff'}
              strokeWidth={isHover ? 1.8 : 0.7}
              style={{ cursor: 'pointer', transition: 'opacity 0.15s ease' }}
              onMouseEnter={() => setHovered(pt)}
              onMouseLeave={() => setHovered(prev => (prev?.session_id === pt.session_id ? null : prev))}
              onClick={() =>
                onSelectCluster?.(selectedClusterId === pt.cluster_id ? null : pt.cluster_id)
              }
            >
              <title>{`${pt.cluster_label} · Session ${pt.session_id.slice(0, 8)} (${pt.pca_x.toFixed(2)}, ${pt.pca_y.toFixed(2)})`}</title>
            </circle>
          );
        })}

        {/* Cluster centroids */}
        {profiles.map((prof, idx) => {
          if (!prof.pca_centroid) return null;
          const cx = scaleX(prof.pca_centroid.x);
          const cy = scaleY(prof.pca_centroid.y);
          const color = colorMap.get(prof.cluster_id) || CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
          return (
            <g
              key={`centroid-${prof.cluster_id}`}
              style={{ cursor: 'pointer' }}
              onClick={() =>
                onSelectCluster?.(selectedClusterId === prof.cluster_id ? null : prof.cluster_id)
              }
            >
              <polygon
                points={`${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}`}
                fill={color}
                stroke="var(--zen-fg)"
                strokeWidth={1.6}
              />
              <title>{`Centroid: ${prof.label}`}</title>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          style={{
            marginTop: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--zen-surface-sunken)',
            border: '1px solid var(--fl-border-subtle, var(--zen-border))',
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div>
            <strong>{hovered.cluster_label}</strong> &bull;{' '}
            <span style={{ fontFamily: 'monospace' }}>{hovered.session_id.slice(0, 12)}</span> &bull;{' '}
            PCA ({hovered.pca_x.toFixed(2)}, {hovered.pca_y.toFixed(2)})
            {hovered.features && (
              <>
                {' '}
                &bull; {hovered.features.total_page_visits ?? 0} pages,{' '}
                {(hovered.features.events_per_minute ?? 0).toFixed(1)} ev/min,{' '}
                {hovered.features.navigation_loop_count ?? 0} loops
              </>
            )}
          </div>
          {websiteId && (
            <Link
              href={`/websites/${websiteId}/user-journey?session=${hovered.session_id}`}
              style={{ fontWeight: 600 }}
            >
              Inspect Journey &rarr;
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
