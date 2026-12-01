import { describe, expect, it } from 'vitest';
import {
  buildMasterNavigationGraph,
  normalizeMasterNodeIdentifier,
  type RawNavigationEvent,
} from './master-graph-engine';

describe('master-graph-engine', () => {
  it('handles empty datasets gracefully', () => {
    const result = buildMasterNavigationGraph([]);
    expect(result.nodes).toEqual([]);
    expect(result.edges).toEqual([]);
    expect(result.loopPatterns).toEqual([]);
    expect(result.summary.totalSessions).toBe(0);
    expect(result.summary.totalEvents).toBe(0);
    expect(result.summary.isTruncated).toBe(false);
  });

  it('normalizes paths, redacts sensitive query params, and identifies node kinds', () => {
    const page = normalizeMasterNodeIdentifier({
      urlPath: 'pricing/',
      urlQuery: '?plan=pro&token=secret123',
      eventType: 1,
    });
    expect(page).toEqual({
      nodeId: 'page:/pricing',
      label: '/pricing',
      urlPath: '/pricing',
      kind: 'page',
    });

    const evt = normalizeMasterNodeIdentifier({
      urlPath: '/pricing',
      urlQuery: '?api_key=abc',
      eventType: 2,
      eventName: 'signup-click',
    });
    expect(evt.nodeId).toBe('event:signup-click');
    expect(evt.kind).toBe('event');
    expect(evt.urlPath).not.toContain('abc');
    expect(decodeURIComponent(evt.urlPath)).toContain('[REDACTED]');

    const err = normalizeMasterNodeIdentifier({
      urlPath: '/500',
      eventType: 1,
      eventName: 'checkout-error',
    });
    expect(err.kind).toBe('error');
    expect(err.nodeId).toBe('error:checkout-error');
  });

  it('aggregates DFG transitions without merging unrelated sessions', () => {
    const events: RawNavigationEvent[] = [
      // Session 1: / -> /pricing -> /signup
      {
        sessionId: 'sess-1',
        visitId: 'v-1',
        createdAt: '2026-09-22T10:00:00.000Z',
        urlPath: '/',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: 'sess-1',
        visitId: 'v-1',
        createdAt: '2026-09-22T10:00:20.000Z',
        urlPath: '/pricing',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: 'sess-1',
        visitId: 'v-1',
        createdAt: '2026-09-22T10:01:00.000Z',
        urlPath: '/signup',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      // Session 2 (different session starting directly on /docs): /docs -> /pricing
      {
        sessionId: 'sess-2',
        visitId: 'v-2',
        createdAt: '2026-09-22T10:05:00.000Z',
        urlPath: '/docs',
        eventType: 1,
        device: 'mobile',
        browser: 'safari',
      },
      {
        sessionId: 'sess-2',
        visitId: 'v-2',
        createdAt: '2026-09-22T10:05:30.000Z',
        urlPath: '/pricing',
        eventType: 1,
        device: 'mobile',
        browser: 'safari',
      },
    ];

    const result = buildMasterNavigationGraph(events);

    // Verify no artificial edge from sess-1's /signup -> sess-2's /docs
    expect(
      result.edges.find(e => e.source === 'page:/signup' && e.target === 'page:/docs'),
    ).toBeUndefined();

    expect(result.summary.totalSessions).toBe(2);
    expect(result.summary.totalTraces).toBe(2);
    expect(result.summary.totalEvents).toBe(5);
    expect(result.summary.totalTransitions).toBe(3);

    const pricingNode = result.nodes.find(n => n.id === 'page:/pricing');
    expect(pricingNode).toBeDefined();
    expect(pricingNode?.data.totalVisits).toBe(2);
    expect(pricingNode?.data.uniqueVisitors).toBe(2);
    expect(pricingNode?.data.incomingTransitions).toBe(2);
    expect(pricingNode?.data.outgoingTransitions).toBe(1);
    expect(pricingNode?.data.exitCount).toBe(1);
    expect(pricingNode?.data.observedExitRate).toBe(0.5);

    const rootToPricing = result.edges.find(
      e => e.source === 'page:/' && e.target === 'page:/pricing',
    );
    expect(rootToPricing?.data.transitionCount).toBe(1);
    expect(rootToPricing?.data.avgDurationMs).toBe(20000);
    expect(rootToPricing?.data.avgDurationText).toBe('20s');
    expect(rootToPricing?.data.percentageOfSourceOutgoing).toBe(100);
  });

  it('detects navigation loops, repeated transitions, and visual color roles', () => {
    const events: RawNavigationEvent[] = [
      // Session A loops: / -> /docs -> / -> /docs -> /checkout (exit)
      {
        sessionId: 'sA',
        visitId: 'vA',
        createdAt: '2026-09-22T09:00:00Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 'sA',
        visitId: 'vA',
        createdAt: '2026-09-22T09:00:10Z',
        urlPath: '/docs',
        eventType: 1,
      },
      {
        sessionId: 'sA',
        visitId: 'vA',
        createdAt: '2026-09-22T09:00:25Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 'sA',
        visitId: 'vA',
        createdAt: '2026-09-22T09:00:40Z',
        urlPath: '/docs',
        eventType: 1,
      },
      {
        sessionId: 'sA',
        visitId: 'vA',
        createdAt: '2026-09-22T09:01:00Z',
        urlPath: '/checkout',
        eventType: 1,
      },
      // Session B enters /, fires custom event, hits error
      {
        sessionId: 'sB',
        visitId: 'vB',
        createdAt: '2026-09-22T09:10:00Z',
        urlPath: '/',
        eventType: 1,
      },
      {
        sessionId: 'sB',
        visitId: 'vB',
        createdAt: '2026-09-22T09:10:15Z',
        urlPath: '/',
        eventType: 2,
        eventName: 'buy-now',
      },
      {
        sessionId: 'sB',
        visitId: 'vB',
        createdAt: '2026-09-22T09:10:20Z',
        urlPath: '/500',
        eventType: 1,
        eventName: 'payment-error',
      },
    ];

    const result = buildMasterNavigationGraph(events);

    expect(result.loopPatterns.length).toBeGreaterThanOrEqual(2);
    expect(result.loopPatterns.some(l => l.label === '/ -> /docs -> /')).toBe(true);

    const rootNode = result.nodes.find(n => n.id === 'page:/');
    const checkoutNode = result.nodes.find(n => n.id === 'page:/checkout');
    const eventNode = result.nodes.find(n => n.id === 'event:buy-now');
    const errorNode = result.nodes.find(n => n.id === 'error:payment-error');

    expect(rootNode?.data.colorRole).toBe('entry');
    expect(rootNode?.data.hasLoop).toBe(true);
    expect(checkoutNode?.data.colorRole).toBe('high-exit');
    expect(checkoutNode?.data.observedExitRate).toBe(1);
    expect(eventNode?.data.colorRole).toBe('event');
    expect(errorNode?.data.colorRole).toBe('error');

    const rootToDocs = result.edges.find(e => e.source === 'page:/' && e.target === 'page:/docs');
    expect(rootToDocs?.data.transitionCount).toBe(2);
    expect(rootToDocs?.data.isCycleEdge).toBe(true);
    expect(rootToDocs?.data.avgDurationMs).toBe(12500);
  });

  it('supports filtering by device, browser, entryPage, exitPage, eventMode, minFrequency, and maxNodes', () => {
    const events: RawNavigationEvent[] = [
      {
        sessionId: '1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:00:00Z',
        urlPath: '/home',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: '1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:00:10Z',
        urlPath: '/home',
        eventType: 2,
        eventName: 'hero-cta',
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: '1',
        visitId: 'v1',
        createdAt: '2026-09-22T10:00:20Z',
        urlPath: '/pricing',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: '2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:00Z',
        urlPath: '/landing',
        eventType: 1,
        device: 'mobile',
        browser: 'safari',
      },
      {
        sessionId: '2',
        visitId: 'v2',
        createdAt: '2026-09-22T11:00:30Z',
        urlPath: '/about',
        eventType: 1,
        device: 'mobile',
        browser: 'safari',
      },
    ];

    // Pageviews only bridges /home -> /pricing directly
    const pageviewsOnly = buildMasterNavigationGraph(events, {
      device: 'desktop',
      browser: 'chrome',
      eventMode: 'pageviews',
    });
    expect(pageviewsOnly.summary.totalSessions).toBe(1);
    expect(pageviewsOnly.nodes.map(n => n.id)).toEqual(['page:/home', 'page:/pricing']);
    expect(pageviewsOnly.edges[0].source).toBe('page:/home');
    expect(pageviewsOnly.edges[0].target).toBe('page:/pricing');

    // Filter by entryPage
    const mobileOnly = buildMasterNavigationGraph(events, { entryPage: '/landing' });
    expect(mobileOnly.summary.totalTraces).toBe(1);
    expect(mobileOnly.nodes.some(n => n.id === 'page:/about')).toBe(true);
    expect(mobileOnly.nodes.some(n => n.id === 'page:/home')).toBe(false);

    // Filter by minTransitionFrequency = 2 drops all single edges
    const highFreq = buildMasterNavigationGraph(events, { minTransitionFrequency: 2 });
    expect(highFreq.edges.length).toBe(0);

    // Max nodes cap truncates cleanly
    const capped = buildMasterNavigationGraph(events, { maxNodes: 2 });
    expect(capped.summary.displayedNodes).toBe(2);
    expect(capped.summary.totalNodesRaw).toBe(5);
    expect(capped.summary.isTruncated).toBe(true);
  });
});
