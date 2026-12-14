'use client';

import { useState } from 'react';

export interface FrictionPageMetric {
  page: string;
  friction_score: number;
  severity: 'high' | 'moderate' | 'low' | string;
  visits: number;
  unique_sessions: number;
  loop_hits: number;
  repeat_hits: number;
  error_hits: number;
  rapid_hits: number;
  avg_dwell_sec: number;
  observations: string[];
  suggestions: string[];
}

function severityColor(score: number): string {
  if (score >= 60) return '#ef4444';
  if (score >= 30) return '#f59e0b';
  return '#10b981';
}

function cellBg(intensity: number, color: string): string {
  if (intensity <= 0) return 'var(--zen-surface-sunken)';
  if (color === '#ef4444') return `rgba(239, 68, 68, ${Math.min(0.65, 0.14 + intensity * 0.5)})`;
  if (color === '#f59e0b') return `rgba(245, 158, 11, ${Math.min(0.65, 0.14 + intensity * 0.5)})`;
  return `rgba(16, 185, 129, ${Math.min(0.5, 0.12 + intensity * 0.35)})`;
}

export function UxFrictionHeatmap({ pages }: { pages: FrictionPageMetric[] }) {
  const [selectedPage, setSelectedPage] = useState<string | null>(pages[0]?.page ?? null);

  if (!pages.length) {
    return (
      <div
        style={{ padding: 24, textAlign: 'center', color: 'var(--zen-fg-muted)', fontSize: 12 }}
        data-test="ux-friction-heatmap-empty"
      >
        Calibrate UX friction scoring to render the page-level friction heatmap.
      </div>
    );
  }

  const maxLoops = Math.max(1, ...pages.map(p => p.loop_hits));
  const maxRepeats = Math.max(1, ...pages.map(p => p.repeat_hits));
  const maxErrors = Math.max(1, ...pages.map(p => p.error_hits));
  const maxRapids = Math.max(1, ...pages.map(p => p.rapid_hits));

  const inspected = pages.find(p => p.page === selectedPage) || pages[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-test="ux-friction-heatmap">
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 4, fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Page
              </th>
              <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Score
              </th>
              <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Loops
              </th>
              <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Repeats
              </th>
              <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Errors
              </th>
              <th style={{ textAlign: 'center', padding: '4px 8px', color: 'var(--zen-fg-muted)' }}>
                Rapid Steps
              </th>
            </tr>
          </thead>
          <tbody>
            {pages.slice(0, 14).map(p => {
              const color = severityColor(p.friction_score);
              const isSel = inspected?.page === p.page;
              return (
                <tr
                  key={p.page}
                  onClick={() => setSelectedPage(p.page)}
                  style={{
                    cursor: 'pointer',
                    outline: isSel ? '1px solid var(--zen-primary)' : undefined,
                  }}
                >
                  <td
                    style={{
                      padding: '6px 8px',
                      fontWeight: 600,
                      borderRadius: 6,
                      background: isSel ? 'var(--zen-surface-sunken)' : 'transparent',
                    }}
                  >
                    {p.page}
                    <div style={{ fontSize: 10, color: 'var(--zen-fg-muted)', fontWeight: 400 }}>
                      {p.visits} visits &bull; avg {p.avg_dwell_sec}s
                    </div>
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontWeight: 700,
                      color,
                      background: cellBg(p.friction_score / 100, color),
                    }}
                  >
                    {p.friction_score.toFixed(1)}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: cellBg(p.loop_hits / maxLoops, '#f59e0b'),
                    }}
                  >
                    {p.loop_hits}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: cellBg(p.repeat_hits / maxRepeats, '#f59e0b'),
                    }}
                  >
                    {p.repeat_hits}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: cellBg(p.error_hits / maxErrors, '#ef4444'),
                    }}
                  >
                    {p.error_hits}
                  </td>
                  <td
                    style={{
                      textAlign: 'center',
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: cellBg(p.rapid_hits / maxRapids, '#f59e0b'),
                    }}
                  >
                    {p.rapid_hits}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {inspected && (
        <div
          style={{
            padding: 12,
            borderRadius: 10,
            background: 'var(--zen-surface-sunken)',
            border: '1px solid var(--fl-border-subtle, var(--zen-border))',
            fontSize: 12,
          }}
          data-test="ux-friction-page-inspector"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <strong>Evidence &amp; Suggestions for {inspected.page}</strong>
            <span style={{ fontWeight: 700, color: severityColor(inspected.friction_score) }}>
              Friction {inspected.friction_score}/100 ({inspected.severity})
            </span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--zen-fg-muted)', lineHeight: 1.5 }}>
            {inspected.suggestions.map(sug => (
              <li key={sug}>{sug}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
