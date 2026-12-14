import { z } from 'zod';
import {
  attributionReportSchema,
  breakdownReportSchema,
  filterParams,
  funnelReportSchema,
  goalReportSchema,
  heatmapReportSchema,
  journeyReportSchema,
  pagingParams,
  timezoneParam,
  unitParam,
} from './schema';

// GET analytics have one authoritative timestamp range. Dynamic filters are retained by parseRequest.
export const analyticsParams = {
  ...filterParams,
  startAt: z.coerce.number().int().min(0).max(8640000000000000),
  endAt: z.coerce.number().int().min(0).max(8640000000000000),
  timezone: timezoneParam.optional(),
  unit: unitParam.optional(),
};

export function jsonQuery<T extends z.ZodType>(schema: T) {
  return z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Invalid JSON query parameter' });
        return z.NEVER;
      }
    })
    .pipe(schema);
}

export function analyticsSchema<T extends z.ZodRawShape>(shape: T) {
  return z
    .object({ ...analyticsParams, ...shape })
    .refine((data: Record<string, unknown>) => Number(data.endAt) >= Number(data.startAt), {
      message: 'endAt must be greater than or equal to startAt',
      path: ['endAt'],
    });
}

export const journeyQuerySchema = analyticsSchema(
  journeyReportSchema.shape.parameters.omit({ startDate: true, endDate: true }).shape,
);
export const retentionQuerySchema = analyticsSchema({});
export const breakdownQuerySchema = analyticsSchema({
  fields: jsonQuery(breakdownReportSchema.shape.parameters.shape.fields),
});
export const attributionQuerySchema = analyticsSchema(
  attributionReportSchema.shape.parameters.omit({ startDate: true, endDate: true }).shape,
);
export const heatmapQuerySchema = analyticsSchema(
  heatmapReportSchema.shape.parameters.omit({ startDate: true, endDate: true }).shape,
);

export const funnelParametersSchema = funnelReportSchema.shape.parameters.omit({
  startDate: true,
  endDate: true,
});
export const goalParametersSchema = goalReportSchema.shape.parameters.omit({
  startDate: true,
  endDate: true,
});
export const funnelQuerySchema = analyticsSchema({
  ...funnelParametersSchema.shape,
  steps: jsonQuery(funnelParametersSchema.shape.steps),
});
export const goalQuerySchema = analyticsSchema(goalParametersSchema.shape);
export const savedStatsQuerySchema = analyticsSchema({});
export const definitionListSchema = z.object({ ...pagingParams, search: z.string().optional() });
export const funnelDefinitionSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  parameters: funnelParametersSchema,
});
export const goalDefinitionSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  parameters: goalParametersSchema,
});

export const performanceStatsQuerySchema = analyticsSchema({});
export const performanceChartQuerySchema = analyticsSchema({
  metric: z.enum(['lcp', 'inp', 'cls', 'fcp', 'ttfb']).optional(),
});
export const performanceMetricsQuerySchema = analyticsSchema({
  metric: z.enum(['lcp', 'inp', 'cls', 'fcp', 'ttfb']).optional(),
  type: z.enum(['path', 'title', 'device', 'browser']),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});
export const utmMetricsQuerySchema = analyticsSchema({
  type: z.enum(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']),
});
export const masterGraphQuerySchema = analyticsSchema({
  eventMode: z.enum(['all', 'pageviews', 'events']).optional(),
  sessionClassification: z.enum(['all', 'normal', 'unusual']).optional(),
  deviceFilter: z.string().max(100).optional(),
  browserFilter: z.string().max(100).optional(),
  entryPage: z.string().max(500).optional(),
  exitPage: z.string().max(500).optional(),
  minTransitionFrequency: z.coerce.number().int().min(1).max(1000).optional(),
  maxNodes: z.coerce.number().int().min(1).max(200).optional(),
  simplifiedMode: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(100).max(10000).optional(),
});
export const anomaliesQuerySchema = analyticsSchema({
  classification: z.enum(['all', 'normal', 'unusual']).optional(),
  search: z.string().max(200).optional(),
});
export const anomaliesActionSchema = z.object({
  action: z.enum(['train', 'retrain', 'analyze', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  contamination: z.coerce.number().min(0.01).max(0.45).optional(),
  background: z.boolean().optional(),
});

export const mlModelsActionSchema = z.object({
  modelType: z.enum([
    'anomaly_detection',
    'clustering',
    'navigation_prediction',
    'ux_friction',
    'conversion_prediction',
    'traffic_forecasting',
  ]),
  action: z.enum(['train', 'retrain', 'predict', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  background: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});
