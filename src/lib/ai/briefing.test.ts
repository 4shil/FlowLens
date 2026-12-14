import { describe, expect, it, vi } from 'vitest';
import { synthesizeCrossModelInsights } from './briefing';

vi.mock('@/lib/prisma', () => ({ default: { client: {} } }));

describe('Phase 4: Cross-Model Behavioral Insights Synthesis', () => {
  it('links friction loops, unusual sessions, conversion impact, and forecast spikes without causal overclaiming', () => {
    const insights = synthesizeCrossModelInsights({
      websiteId: 'site-1',
      models: [
        { model_type: 'anomaly_detection', status: 'trained', is_preliminary: false },
        { model_type: 'clustering', status: 'trained', is_preliminary: false },
      ],
      anomalies: {
        summary: {
          totalAnalyzed: 80,
          unusualCount: 14,
          anomalyPercentage: 17.5,
          patternBreakdown: [{ type: 'rapid', label: 'Rapid Interactions', count: 6 }],
        },
        records: [{ sessionId: 'sess-a1', classification: 'unusual', anomalyScore: 0.91 }],
      },
      friction: {
        pages: [{ page: '/checkout', friction_score: 72, loop_hits: 8, repeat_hits: 4, error_hits: 3 }],
      },
      navigation: {
        deviations: [{ session_id: 'sess-a1', from_label: '/cart', to_label: '/catalog', expected_top: '/checkout' }],
        metrics: { top_3_accuracy: 0.72 },
      },
      conversion: {
        metrics: { conversion_rate: 0.12 },
        featureImportances: [{ feature: 'events_per_minute', importance: 0.42, direction: 'higher' }],
      },
      forecasting: {
        method: 'holt_winters_seasonal',
        isFallback: false,
        deviations: [{ timestamp: '2026-12-08', actual: 310, expected: 140, direction: 'spike', z_score: 3.1 }],
      },
    });

    expect(insights.some(i => i.id === 'xmodel-friction-anomaly-conversion')).toBe(true);
    expect(insights.some(i => i.id === 'xmodel-nav-friction-divergence')).toBe(true);
    expect(insights.some(i => i.id === 'xmodel-forecast-anomaly')).toBe(true);
    const main = insights.find(i => i.id === 'xmodel-friction-anomaly-conversion')!;
    expect(main.enginesInvolved).toContain('UX Friction Scorer');
    expect(main.enginesInvolved).toContain('Isolation Forest');
    expect(main.interpretationNote).not.toMatch(/proves causation/i);
  });
});
