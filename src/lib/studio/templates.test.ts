import { describe, expect, it } from 'vitest';
import { DASHBOARD_TEMPLATES, getDashboardTemplate } from './templates';
import { ALL_WIDGET_TYPES } from './widget-registry';

describe('dashboard templates', () => {
  it('defines all 6 required FlowLens Studio templates', () => {
    const ids = DASHBOARD_TEMPLATES.map(t => t.id);
    expect(ids).toEqual([
      'executive-overview',
      'behavior-analytics',
      'anomaly-intelligence',
      'live-monitor',
      'ecommerce-funnel',
      'blank-custom',
    ]);

    for (const tpl of DASHBOARD_TEMPLATES) {
      expect(tpl.title.length).toBeGreaterThan(2);
      expect(tpl.description.length).toBeGreaterThan(10);
      for (const w of tpl.widgets) {
        expect(ALL_WIDGET_TYPES).toContain(w.type);
      }
    }
  });

  it('keeps blank-custom empty and resolves fallback safely', () => {
    const blank = getDashboardTemplate('blank-custom');
    expect(blank.widgets).toHaveLength(0);
    expect(getDashboardTemplate('missing-id').id).toBe('executive-overview');
  });
});
