import { describe, expect, it } from 'vitest';
import {
  ALL_WIDGET_TYPES,
  clampWidgetColSpan,
  createWidgetInstance,
  getWidgetDefinition,
} from './widget-registry';

describe('widget-registry', () => {
  it('registers all 17 FlowLens Studio widget types with valid size constraints', () => {
    expect(ALL_WIDGET_TYPES).toHaveLength(17);
    expect(ALL_WIDGET_TYPES).toContain('world_map');
    expect(ALL_WIDGET_TYPES).toContain('user_flow_sankey');
    expect(ALL_WIDGET_TYPES).toContain('compact_kpi_strip');
    for (const type of ALL_WIDGET_TYPES) {
      const def = getWidgetDefinition(type);
      expect(def.minColSpan).toBeGreaterThanOrEqual(1);
      expect(def.maxColSpan).toBeLessThanOrEqual(4);
      expect(def.defaultColSpan).toBeGreaterThanOrEqual(def.minColSpan);
      expect(def.defaultColSpan).toBeLessThanOrEqual(def.maxColSpan);
    }
  });

  it('clamps widget column spans to defined bounds', () => {
    expect(clampWidgetColSpan('kpi_card', 99)).toBe(2);
    expect(clampWidgetColSpan('kpi_card', 0)).toBe(1);
    expect(clampWidgetColSpan('line_chart', 1)).toBe(2);

    const instance = createWidgetInstance('master_graph_preview', { colSpan: 1 });
    expect(instance.colSpan).toBe(2);
    expect(instance.title).toBe('Master Navigation Graph');
  });
});
