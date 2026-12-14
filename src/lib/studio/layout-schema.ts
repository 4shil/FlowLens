import { z } from 'zod';
import type { StudioDashboardLayout, WidgetInstance, WidgetType } from './types';
import { ALL_WIDGET_TYPES, clampWidgetColSpan } from './widget-registry';

const widgetTypeEnum = z.enum(ALL_WIDGET_TYPES as [WidgetType, ...WidgetType[]]);

export const widgetInstanceSchema = z.object({
  id: z.string().min(1).max(100),
  type: widgetTypeEnum,
  title: z.string().min(1).max(120),
  subtitle: z.string().max(240).optional(),
  colSpan: z.number().int().min(1).max(4),
  rowSpan: z.number().int().min(1).max(2).optional(),
  config: z
    .object({
      metric: z.enum(['pageviews', 'visitors', 'visits', 'bounces', 'totaltime']).optional(),
      breakdownType: z.enum(['path', 'referrer', 'browser', 'os', 'device', 'country']).optional(),
      limit: z.number().int().min(1).max(50).optional(),
      funnelSteps: z.array(z.string().max(200)).max(10).optional(),
      showComparison: z.boolean().optional(),
      customChart: z.record(z.string(), z.any()).optional(),
    })
    .optional(),
});

export const studioLayoutPayloadSchema = z.object({
  id: z.string().max(100).optional(),
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional().default(''),
  templateId: z.string().min(1).max(100),
  websiteId: z.string().max(100).optional(),
  widgets: z.array(widgetInstanceSchema).max(40),
});

export function normalizeStudioWidgets(widgets: WidgetInstance[]): WidgetInstance[] {
  return widgets.map(w => ({
    ...w,
    colSpan: clampWidgetColSpan(w.type, w.colSpan),
  }));
}

export function reorderWidgets(
  widgets: WidgetInstance[],
  sourceId: string,
  targetId: string,
): WidgetInstance[] {
  const fromIdx = widgets.findIndex(w => w.id === sourceId);
  const toIdx = widgets.findIndex(w => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
    return widgets;
  }
  const next = [...widgets];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function serializeStudioLayoutJson(layout: StudioDashboardLayout): string {
  return JSON.stringify(
    {
      schema: 'flowlens-studio-v1',
      name: layout.name,
      description: layout.description,
      templateId: layout.templateId,
      websiteId: layout.websiteId,
      widgets: normalizeStudioWidgets(layout.widgets),
    },
    null,
    2,
  );
}

export function parseStudioLayoutJson(raw: string): {
  name: string;
  description: string;
  templateId: string;
  websiteId?: string;
  widgets: WidgetInstance[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON syntax.');
  }

  const result = studioLayoutPayloadSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message || 'Invalid FlowLens layout schema.');
  }

  return {
    name: result.data.name,
    description: result.data.description,
    templateId: result.data.templateId,
    websiteId: result.data.websiteId,
    widgets: normalizeStudioWidgets(result.data.widgets),
  };
}
