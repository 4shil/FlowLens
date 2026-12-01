import { describe, expect, it } from 'vitest';
import { buildMasterNavigationGraph, type RawNavigationEvent } from './master-graph-engine';
import { generateMasterGraphInsights } from './master-graph-insights';

describe('master-graph-insights', () => {
  it('returns empty list for an empty graph', () => {
    const emptyGraph = buildMasterNavigationGraph([]);
    expect(generateMasterGraphInsights(emptyGraph)).toEqual([]);
  });

  it('produces evidence-backed statistical insights without speculative claims', () => {
    const events: RawNavigationEvent[] = [
      // Session 1: / -> /pricing -> /checkout (60s duration between pricing and checkout)
      {
        sessionId: 's1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:00:00Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 's1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:00:10Z',
        urlPath: '/pricing',
        eventType: 1,
      },
      {
        sessionId: 's1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:01:10Z',
        urlPath: '/checkout',
        eventType: 1,
      },
      // Session 2: / -> /pricing -> / -> /pricing (loop!)
      {
        sessionId: 's2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:00Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 's2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:05Z',
        urlPath: '/pricing',
        eventType: 1,
      },
      {
        sessionId: 's2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:15Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 's2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:20Z',
        urlPath: '/pricing',
        eventType: 1,
      },
      // Session 3: / -> /about (rare single transition)
      {
        sessionId: 's3',
        visitId: 'v3',
        createdAt: '2026-09-22T12:00:00Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 's3',
        visitId: 'v3',
        createdAt: '2026-09-22T12:00:12Z',
        urlPath: '/about',
        eventType: 1,
      },
    ];

    const graph = buildMasterNavigationGraph(events);
    const insights = generateMasterGraphInsights(graph);

    const categories = insights.map(i => i.category);
    expect(categories).toContain('traffic');
    expect(categories).toContain('entry');
    expect(categories).toContain('path');
    expect(categories).toContain('exit');
    expect(categories).toContain('loop');
    expect(categories).toContain('timing');
    expect(categories).toContain('rare');

    for (const insight of insights) {
      expect(insight.evidence.length).toBeGreaterThan(5);
      // Verify neutral phrasing (never equate exits to failure/abandonment or duration to poor performance)
      expect(insight.description.toLowerCase()).not.toContain('poor website performance');
      expect(insight.description.toLowerCase()).not.toContain('abandoned because');
    }

    const commonPath = insights.find(i => i.category === 'path');
    expect(commonPath?.title).toContain('/ → /pricing');
    expect(commonPath?.evidence).toContain('3 transition(s)');
  });
});
