import type { AiVisualizationSpec } from './visualization-schema';

/** Persists a validated AI chart specification as a Dashboard Studio `ai_custom_chart` widget. */
export async function saveAiChartToStudio(
  api: { get: <T>(url: string, params?: any) => Promise<T>; post: <T>(url: string, body?: any) => Promise<T> },
  websiteId: string,
  spec: AiVisualizationSpec,
) {
  const existingRes: any = await api.get('/studio/layouts', { websiteId }).catch(() => ({ layouts: [] }));
  const layouts: any[] = existingRes?.layouts || [];
  const target =
    layouts.find(l => l.templateId === 'ai-saved-insights') ||
    layouts[0] || {
      name: 'AI Saved Insights',
      description: 'Saved visualizations generated from Ask FlowLens conversational analytics.',
      templateId: 'ai-saved-insights',
      websiteId,
      widgets: [],
    };

  const widget = {
    id: `ai_custom_chart-${Date.now().toString(36)}`,
    type: 'ai_custom_chart',
    title: spec.title,
    subtitle: spec.subtitle || spec.sourceModel || 'Saved from Ask FlowLens',
    colSpan: 2,
    rowSpan: 1,
    config: {
      customChart: spec,
    },
  };

  const nextWidgets = [...(target.widgets || []), widget].slice(-40);
  await api.post('/studio/layouts', {
    ...(target.id ? { id: target.id } : {}),
    name: target.name || 'AI Saved Insights',
    description: target.description || '',
    templateId: target.templateId || 'ai-saved-insights',
    websiteId,
    widgets: nextWidgets,
  });
}
