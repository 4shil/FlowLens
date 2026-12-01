import { describe, expect, it } from 'vitest';
import { parseStudioLayoutJson, reorderWidgets, serializeStudioLayoutJson } from './layout-schema';
import { createWidgetInstance } from './widget-registry';

describe('layout-schema', () => {
  it('reorders widgets cleanly without mutation', () => {
    const a = createWidgetInstance('kpi_card', { id: 'a', title: 'A' });
    const b = createWidgetInstance('line_chart', { id: 'b', title: 'B' });
    const c = createWidgetInstance('top_pages', { id: 'c', title: 'C' });

    const reordered = reorderWidgets([a, b, c], 'c', 'a');
    expect(reordered.map(w => w.id)).toEqual(['c', 'a', 'b']);
  });

  it('serializes and parses studio layout JSON with span clamping', () => {
    const json = serializeStudioLayoutJson({
      id: 'layout-1',
      name: 'My Custom Studio',
      description: 'Test export',
      templateId: 'executive-overview',
      websiteId: 'site-1',
      updatedAt: '2026-12-01T00:00:00Z',
      widgets: [createWidgetInstance('kpi_card', { id: 'k1', colSpan: 2 })],
    });

    const parsed = parseStudioLayoutJson(json);
    expect(parsed.name).toBe('My Custom Studio');
    expect(parsed.widgets).toHaveLength(1);
    expect(parsed.widgets[0].colSpan).toBe(2);

    expect(() => parseStudioLayoutJson('not-json')).toThrow('Invalid JSON syntax.');
    expect(() => parseStudioLayoutJson(JSON.stringify({ name: '' }))).toThrow();
  });
});
