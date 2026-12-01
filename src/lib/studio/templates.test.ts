import { describe, expect, it } from 'vitest';
import { DASHBOARD_TEMPLATES, getDashboardTemplate } from './templates';
import { ALL_WIDGET_TYPES } from './widget-registry';

describe('dashboard templates', () => {
  it('defines all 7 curated templates plus blank-custom with unique layouts and preview patterns', () => {
    const ids = DASHBOARD_TEMPLATES.map(t => t.id);
    expect(ids).toEqual([
      'overview',
      'user-flow',
      'visitor-intelligence',
      'behavior-analytics',
      'global-audience',
      'ml-intelligence',
      'live-monitor',
      'blank-custom',
    ]);

    for (const tpl of DASHBOARD_TEMPLATES) {
      expect(tpl.title.length).toBeGreaterThan(2);
      expect(tpl.description.length).toBeGreaterThan(10);
      expect(tpl.previewPattern).toBeTruthy();
      for (const w of tpl.widgets) {
        expect(ALL_WIDGET_TYPES).toContain(w.type);
      }
    }

    const overview = getDashboardTemplate('overview');
    const overviewTypes = overview.widgets.map(w => w.type);
    expect(overviewTypes).toContain('world_map');
    expect(overviewTypes).toContain('user_flow_sankey');
    expect(overviewTypes).toContain('compact_kpi_strip');
  });

  it('keeps blank-custom empty and resolves unknown template IDs to overview', () => {
    const blank = getDashboardTemplate('blank-custom');
    expect(blank.widgets).toHaveLength(0);
    expect(getDashboardTemplate('missing-id').id).toBe('overview');
  });
});
