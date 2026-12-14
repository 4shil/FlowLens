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
      funnels: 'Funnels',
      reports: 'Reports',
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
  test('organizes website navigation into AI Workspace, Machine Learning, Analytics, and System sections', () => {
    const { result } = renderHook(() => useWebsiteNavItems('site-1'));
    const sectionLabels = result.current.items.map(s => s.label);
    expect(sectionLabels).toEqual(['AI Workspace', 'Machine Learning', 'Analytics', 'System']);

    const aiSection = result.current.items.find(s => s.label === 'AI Workspace');
    expect(aiSection?.items.map(i => i.id)).toEqual([
      'intelligence-overview',
      'ask-flowlens',
      'insight-centre',
    ]);

    const mlSection = result.current.items.find(s => s.label === 'Machine Learning');
    expect(mlSection?.items.map(i => i.id)).toEqual([
      'anomalies',
      'clusters',
      'predictor',
      'friction',
      'conversion',
      'forecasting',
    ]);

    const analyticsSection = result.current.items.find(s => s.label === 'Analytics');
    expect(analyticsSection?.items.map(i => i.id)).toEqual([
      'traffic-overview',
      'realtime',
      'visitor-map',
      'sessions',
      'master-graph',
      'funnels',
      'reports',
    ]);

    const systemSection = result.current.items.find(s => s.label === 'System');
    expect(systemSection?.items.map(i => i.id)).toEqual([
      'studio',
      'model-management',
      'ai-configuration',
      'websites',
      'settings',
    ]);

    expect(result.current.selectedKey).toBe('master-graph');
  });
});
