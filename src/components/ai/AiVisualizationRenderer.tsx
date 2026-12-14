'use client';

import { useState } from 'react';
import { Bookmark, Check } from '@/components/icons';
import type { AiVisualizationSpec } from '@/lib/ai/visualization-schema';
import { validateAiVisualization } from '@/lib/ai/visualization-schema';

const PALETTE = ['#2563eb', '#0d9488', '#f59e0b', '#e11d48', '#8b5cf6', '#10b981'];

export function AiVisualizationRenderer({
  spec: rawSpec,
  compact = false,
  onSaveToStudio,
}: {
  spec: AiVisualizationSpec | Record<string, any>;
  compact?: boolean;
  onSaveToStudio?: (spec: AiVisualizationSpec) => Promise<void> | void;
}) {
  const spec = validateAiVisualization(rawSpec);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!spec) {
    return null;
  }

  const handleSave = async () => {
    if (!onSaveToStudio) return;
    setSaving(true);
    try {
      await onSaveToStudio(spec);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const primarySeries = spec.series?.[0]?.data || [];

  return (
    <div
      data-test={`ai-viz-${spec.kind}`}
      style={{
        border: '1px solid var(--fl-border-subtle, var(--zen-border))',
        borderRadius: 10,
        padding: compact ? 10 : 12,
        background: 'var(--zen-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{spec.title}</div>
          {(spec.subtitle || spec.sourceModel) && (
            <div style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
              {[spec.subtitle, spec.sourceModel ? `Source: ${spec.sourceModel}` : null]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
        {onSaveToStudio && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || saved}
            data-test="save-ai-viz-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 500,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid var(--fl-border-subtle, var(--zen-border))',
              background: saved ? '#dcfce7' : 'var(--zen-surface-sunken)',
              color: saved ? '#166534' : 'var(--zen-fg)',
              cursor: saving || saved ? 'default' : 'pointer',
              flexShrink: 0,
            }}
          >
            {saved ? <Check size={11} /> : <Bookmark size={11} />}
            <span>{saved ? 'Saved to Studio' : saving ? 'Saving...' : 'Save to Studio'}</span>
          </button>
        )}
      </div>

      {spec.kind === 'summary_table' && spec.columns && spec.rows ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--zen-border)', textAlign: 'left' }}>
                {spec.columns.map((c, idx) => (
                  <th key={idx} style={{ padding: '6px 8px', color: 'var(--zen-fg-muted)', fontWeight: 600 }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spec.rows.map((row, rIdx) => (
                <tr key={rIdx} style={{ borderBottom: '1px solid var(--fl-border-subtle, var(--zen-border))' }}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} style={{ padding: '6px 8px' }}>
                      {cell ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : spec.kind === 'navigation_graph' && spec.links && spec.links.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {spec.links.map((link, idx) => {
            const maxVal = Math.max(1, ...spec.links!.map(l => l.value));
            const widthPct = Math.max(8, Math.round((link.value / maxVal) * 100));
            return (
              <div key={idx} style={{ fontSize: 11.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span>
                    <strong>{link.source}</strong> &rarr; <strong>{link.target}</strong>
                  </span>
                  <span style={{ color: 'var(--zen-fg-muted)' }}>{link.value}</span>
                </div>
                <div style={{ height: 6, borderRadius: 4, background: 'var(--zen-surface-sunken)' }}>
                  <div
                    style={{
                      width: `${widthPct}%`,
                      height: '100%',
                      borderRadius: 4,
                      background: PALETTE[idx % PALETTE.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : spec.kind === 'conversion_funnel' && primarySeries.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(() => {
            const maxVal = Math.max(1, ...primarySeries.map(d => d.y));
            return primarySeries.map((step, idx) => {
              const pct = Math.max(6, Math.round((step.y / maxVal) * 100));
              return (
                <div key={idx} style={{ fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span style={{ fontWeight: 500 }}>
                      {idx + 1}. {String(step.x)}
                    </span>
                    <span style={{ color: 'var(--zen-fg-muted)' }}>
                      {step.y} {step.label ? `(${step.label})` : ''}
                    </span>
                  </div>
                  <div style={{ height: 10, borderRadius: 5, background: 'var(--zen-surface-sunken)' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 5,
                        background: PALETTE[idx % PALETTE.length],
                      }}
                    />
                  </div>
                </div>
              );
            });
          })()}
        </div>
      ) : spec.kind === 'scatter_plot' && primarySeries.length > 0 ? (
        (() => {
          const w = 520;
          const h = compact ? 160 : 200;
          const pad = 28;
          const xs = primarySeries.map(p => (typeof p.x === 'number' ? p.x : 0));
          const ys = primarySeries.map(p => p.y);
          const minX = Math.min(...xs);
          const maxX = Math.max(minX + 1, ...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(minY + 1, ...ys);
          return (
            <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
              <line x1={pad} x2={w - pad} y1={h - pad} y2={h - pad} stroke="var(--zen-border)" />
              <line x1={pad} x2={pad} y1={pad} y2={h - pad} stroke="var(--zen-border)" />
              {primarySeries.map((pt, idx) => {
                const xv = typeof pt.x === 'number' ? pt.x : idx;
                const cx = pad + ((xv - minX) / (maxX - minX || 1)) * (w - 2 * pad);
                const cy = h - pad - ((pt.y - minY) / (maxY - minY || 1)) * (h - 2 * pad);
                const cIdx = typeof pt.cluster === 'number' ? pt.cluster : idx;
                return (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r={4.5}
                    fill={PALETTE[Math.abs(cIdx) % PALETTE.length]}
                    fillOpacity={0.85}
                  >
                    <title>{pt.label || `(${pt.x}, ${pt.y})`}</title>
                  </circle>
                );
              })}
            </svg>
          );
        })()
      ) : (spec.kind === 'line_chart' || spec.kind === 'forecast_comparison') &&
        spec.series &&
        spec.series.some(s => s.data.length > 0) ? (
        (() => {
          const w = 560;
          const h = compact ? 160 : 195;
          const padL = 40;
          const padR = 16;
          const padT = 14;
          const padB = 26;
          const allPts = spec.series!.flatMap(s => s.data);
          const maxY = Math.max(5, ...allPts.map(p => Math.max(p.y, p.y2 ?? p.y))) * 1.1;
          const allXLabels: string[] = [];
          for (const s of spec.series!) {
            for (const p of s.data) {
              const label = String(p.x);
              if (!allXLabels.includes(label)) allXLabels.push(label);
            }
          }
          const nX = Math.max(2, allXLabels.length);
          const toX = (label: string, fallbackIdx: number) => {
            const idx = allXLabels.indexOf(label);
            const i = idx >= 0 ? idx : fallbackIdx;
            return padL + (i / (nX - 1)) * (w - padL - padR);
          };
          const toY = (val: number) => padT + (1 - Math.max(0, val) / maxY) * (h - padT - padB);

          return (
            <div>
              <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                {[0, 0.5, 1].map(frac => {
                  const y = padT + frac * (h - padT - padB);
                  return (
                    <g key={frac}>
                      <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="var(--zen-border)" strokeDasharray="3 3" />
                      <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9" fill="var(--zen-fg-muted)">
                        {Math.round(maxY * (1 - frac))}
                      </text>
                    </g>
                  );
                })}
                {spec.series!.map((s, sIdx) => {
                  if (!s.data.length) return null;
                  const d = s.data
                    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(String(p.x), idx).toFixed(1)} ${toY(p.y).toFixed(1)}`)
                    .join(' ');
                  const color = PALETTE[sIdx % PALETTE.length];
                  return (
                    <g key={s.name}>
                      <path
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth={2}
                        strokeDasharray={sIdx > 0 && spec.kind === 'forecast_comparison' ? '5 3' : undefined}
                      />
                      {s.data.map((p, idx) => (
                        <circle key={idx} cx={toX(String(p.x), idx)} cy={toY(p.y)} r={3} fill={color}>
                          <title>{`${s.name} · ${p.x}: ${p.y}${p.label ? ` (${p.label})` : ''}`}</title>
                        </circle>
                      ))}
                    </g>
                  );
                })}
              </svg>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 11, color: 'var(--zen-fg-muted)' }}>
                {spec.series!.map((s, sIdx) => (
                  <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: PALETTE[sIdx % PALETTE.length] }} />
                    {s.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })()
      ) : primarySeries.length > 0 ? (
        // bar_chart, cluster_distribution, anomaly_distribution
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(() => {
            const maxVal = Math.max(1, ...primarySeries.map(d => d.y));
            return primarySeries.map((item, idx) => {
              const pct = Math.max(4, Math.round((item.y / maxVal) * 100));
              return (
                <div key={idx} style={{ fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {String(item.x)}
                    </span>
                    <span style={{ fontWeight: 600, flexShrink: 0 }}>
                      {item.y}
                      {spec.kind === 'cluster_distribution' ? '%' : ''}
                      {item.label ? ` · ${item.label}` : ''}
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: 'var(--zen-surface-sunken)' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 4,
                        background: PALETTE[idx % PALETTE.length],
                      }}
                    />
                  </div>
                </div>
              );
            });
          })()}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>No numeric series data available.</div>
      )}
    </div>
  );
}
