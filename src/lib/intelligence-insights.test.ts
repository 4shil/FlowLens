import { describe, expect, it } from 'vitest';
import { computeBehavioralHealth, generateExplainableFindings } from './intelligence-insights';

describe('intelligence-insights', () => {
  it('computes transparent behavioral health breakdown from real available components', () => {
    const empty = computeBehavioralHealth({
      anomalyRatePct: 0,
      totalAnalyzed: 0,
      meanFrictionScore: null,
      top3Accuracy: null,
      forecastDeviationCount: null,
      hasForecast: false,
    });
    expect(empty.score).toBeNull();
    expect(empty.status).toBe('insufficient_data');

    const active = computeBehavioralHealth({
      anomalyRatePct: 8,
      totalAnalyzed: 100,
      meanFrictionScore: 20,
      top3Accuracy: 0.9,
      forecastDeviationCount: 1,
      hasForecast: true,
    });
    expect(active.score).toBeGreaterThan(75);
    expect(active.status).toBe('healthy');
    expect(active.components).toHaveLength(4);
  });

  it('generates structured explainable findings with evidence, method, and limitations', () => {
    const findings = generateExplainableFindings({
      anomalies: {
        totalAnalyzed: 50,
        unusualCount: 8,
        anomalyPercentage: 16,
        modelVersion: 'iforest-v2',
        records: [
          {
            sessionId: 'sess-1',
            anomalyScore: 0.91,
            classification: 'unusual',
            observations: ['Rapid bursts detected'],
          },
        ],
        patternBreakdown: [{ type: 'rapid_automation', label: 'Rapid Burst', count: 5 }],
      },
      friction: {
        modelVersion: 'friction-v1',
        highFrictionSessions: 3,
        pages: [
          {
            page: '/checkout',
            friction_score: 68,
            severity: 'high',
            loop_hits: 4,
            repeat_hits: 3,
            error_hits: 2,
            suggestions: ['Inspect checkout error state'],
          },
        ],
      },
    });

    expect(findings).toHaveLength(2);
    expect(findings[0].supportingEvidence).toBeTruthy();
    expect(findings[0].modelOrMethod).toBeTruthy();
    expect(findings[0].limitations).toBeTruthy();
    expect(findings[0].suggestions.length).toBeGreaterThan(0);
  });
});
