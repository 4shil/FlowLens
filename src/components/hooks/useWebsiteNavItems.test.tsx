import { renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { useWebsiteNavItems } from './useWebsiteNavItems';

vi.mock('./useConfig', () => ({
  useConfig: () => ({ cloudMode: false }),
}));

vi.mock('./useMessages', () => ({
  useMessages: () => ({
    t: (val: string) => val,
    labels: {
      traffic: 'Traffic',
      overview: 'Overview',
      events: 'Events',
      sessions: 'Sessions',
      compare: 'Compare',
      breakdown: 'Breakdown',
      behavior: 'Behavior',
      goals: 'Goals',
      funnels: 'Funnels',
      journeys: 'Journeys',
      retention: 'Retention',
      replays: 'Replays',
      heatmaps: 'Heatmaps',
      audience: 'Audience',
      segments: 'Segments',
      cohorts: 'Cohorts',
      growth: 'Growth',
      utm: 'UTM',
      revenue: 'Revenue',
      attribution: 'Attribution',
      monitoring: 'Monitoring',
      realtime: 'Realtime',
      performance: 'Performance',
      settings: 'Settings',
    },
  }),
}));

vi.mock('./useNavigation', () => ({
  useNavigation: () => ({
    pathname: '/websites/site-1/master-graph',
    renderUrl: (path: string) => path,
  }),
}));

describe('useWebsiteNavItems', () => {
  test('includes FlowLens navigation entries and selects active route', () => {
    const { result } = renderHook(() => useWebsiteNavItems('site-1'));
    const flowlensSection = result.current.items.find(section => section.label === 'FlowLens');

    expect(flowlensSection).toBeDefined();
    expect(flowlensSection?.items.map(item => item.id)).toEqual([
      'user-journey',
      'master-graph',
      'anomalies',
      'settings',
    ]);
    expect(result.current.selectedKey).toBe('master-graph');
  });
});
