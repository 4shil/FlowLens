import { z } from 'zod';
import { analyticsSchema } from '@/lib/analytics-schema';
import { uuid } from '@/lib/crypto';
import { type MlModelMetadata, runMlCli } from '@/lib/ml-bridge';
import { enqueueMlJob, listWebsiteMlJobs, upsertMlModelState } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import { getPageviewStats } from '@/queries/sql';

const forecastQuerySchema = analyticsSchema({});

const forecastActionSchema = z.object({
  action: z.enum(['train', 'retrain', 'predict', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  granularity: z.enum(['auto', 'hour', 'day']).optional(),
  horizon: z.coerce.number().int().min(3).max(90).optional(),
  background: z.boolean().optional(),
});

function fillContiguousBuckets(
  rows: Array<{ x: string; y: number }>,
  unit: 'hour' | 'day',
): Array<{ x: string; y: number }> {
  if (!rows || rows.length === 0) return [];
  const stepMs = unit === 'hour' ? 3600 * 1000 : 24 * 3600 * 1000;
  const parsed = rows
    .map(r => {
      const ts = new Date(r.x).getTime();
      return { ts, y: Number(r.y) || 0 };
    })
    .filter(r => Number.isFinite(r.ts))
    .sort((a, b) => a.ts - b.ts);

  if (parsed.length === 0) return [];
  const map = new Map<number, number>();
  for (const r of parsed) {
    const bucketTs = Math.floor(r.ts / stepMs) * stepMs;
    map.set(bucketTs, (map.get(bucketTs) || 0) + r.y);
  }

  const minTs = Math.floor(parsed[0].ts / stepMs) * stepMs;
  const maxTs = Math.floor(parsed[parsed.length - 1].ts / stepMs) * stepMs;
  const out: Array<{ x: string; y: number }> = [];
  // Bound to at most 720 buckets (30 days hourly)
  const maxSteps = 720;
  let steps = 0;
  for (let cur = minTs; cur <= maxTs && steps < maxSteps; cur += stepMs, steps++) {
    out.push({
      x: new Date(cur).toISOString(),
      y: map.get(cur) ?? 0,
    });
  }
  return out;
}

export async function runForecastPipeline(
  websiteId: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: {
    startAt?: number;
    endAt?: number;
    granularity?: 'auto' | 'hour' | 'day';
    horizon?: number;
  } = {},
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli({
      action: 'evaluate',
      websiteId,
      modelType: 'traffic_forecasting',
    });
    return { evaluation };
  }

  if (action === 'predict') {
    return runMlCli({
      action: 'predict',
      websiteId,
      modelType: 'traffic_forecasting',
    });
  }

  const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
  const startDate = options.startAt
    ? new Date(Number(options.startAt))
    : new Date(endDate.getTime() - 60 * 24 * 60 * 60 * 1000);

  const spanDays = Math.max(1, (endDate.getTime() - startDate.getTime()) / (24 * 3600 * 1000));
  const unit: 'hour' | 'day' =
    options.granularity === 'hour' || options.granularity === 'day'
      ? options.granularity
      : spanDays <= 5
        ? 'hour'
        : 'day';

  const rawRows = (await getPageviewStats(websiteId, {
    startDate,
    endDate,
    unit,
    timezone: 'UTC',
  })) as Array<{ x: string; y: number }>;

  let series = fillContiguousBuckets(rawRows || [], unit);
  let resolvedGranularity = unit;
  // Auto fallback to hourly if daily buckets < 14 and granularity was auto
  if (options.granularity !== 'day' && unit === 'day' && series.length < 14) {
    const hourlyRows = (await getPageviewStats(websiteId, {
      startDate,
      endDate,
      unit: 'hour',
      timezone: 'UTC',
    })) as Array<{ x: string; y: number }>;
    const hourlySeries = fillContiguousBuckets(hourlyRows || [], 'hour');
    if (hourlySeries.length > series.length) {
      series = hourlySeries;
      resolvedGranularity = 'hour';
    }
  }

  const result = await runMlCli<
    MlModelMetadata & {
      granularity?: string;
      method?: string;
      is_fallback?: boolean;
      fallback_reason?: string | null;
      historical?: unknown[];
      forecast?: unknown[];
      deviations?: unknown[];
    }
  >({
    action,
    websiteId,
    modelType: 'traffic_forecasting',
    series,
    granularity: resolvedGranularity,
    horizon: options.horizon,
  });

  await upsertMlModelState(websiteId, 'traffic_forecasting', {
    ...result,
    status: result.status || 'error',
  }).catch(() => undefined);

  if (result.status === 'trained') {
    await prisma.client.mlPredictionSnapshot.upsert({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'traffic_forecasting',
          scopeKey: 'default',
        },
      },
      create: {
        id: uuid(),
        websiteId,
        modelType: 'traffic_forecasting',
        scopeKey: 'default',
        modelVersion: result.model_version || 'hw-forecast-v1',
        payload: {
          granularity: result.granularity || resolvedGranularity,
          method: result.method,
          is_fallback: result.is_fallback || false,
          fallback_reason: result.fallback_reason || null,
          historical: result.historical || [],
          forecast: result.forecast || [],
          deviations: result.deviations || [],
        } as any,
        metrics: (result.evaluation_metrics || {}) as any,
        computedAt: new Date(),
      },
      update: {
        modelVersion: result.model_version || 'hw-forecast-v1',
        payload: {
          granularity: result.granularity || resolvedGranularity,
          method: result.method,
          is_fallback: result.is_fallback || false,
          fallback_reason: result.fallback_reason || null,
          historical: result.historical || [],
          forecast: result.forecast || [],
          deviations: result.deviations || [],
        } as any,
        metrics: (result.evaluation_metrics || {}) as any,
        computedAt: new Date(),
      },
    });
  }

  return { modelStatus: result, bucketCount: series.length };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, forecastQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  await getQueryFilters(query, websiteId);

  const [modelStatus, snapshot, jobs] = await Promise.all([
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'traffic_forecasting' }),
    prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'traffic_forecasting',
          scopeKey: 'default',
        },
      },
    }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  const payload = (snapshot?.payload as Record<string, unknown>) || {};
  return json({
    modelStatus,
    granularity: (payload.granularity as string) || null,
    method: (payload.method as string) || null,
    isFallback: Boolean(payload.is_fallback),
    fallbackReason: (payload.fallback_reason as string) || null,
    historical: (payload.historical as unknown[]) || [],
    forecast: (payload.forecast as unknown[]) || [],
    deviations: (payload.deviations as unknown[]) || [],
    metrics: (snapshot?.metrics as Record<string, unknown>) || modelStatus?.evaluation_metrics || null,
    computedAt: snapshot?.computedAt?.toISOString() || modelStatus?.trained_at || null,
    jobs: jobs.filter(j => j.modelType === 'traffic_forecasting'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, forecastActionSchema);
  if (error) return error();

  const { websiteId } = await params;
  const action = body.action as 'train' | 'retrain' | 'predict' | 'evaluate';

  if (action === 'train' || action === 'retrain') {
    if (!(await canUpdateWebsite(auth, websiteId))) {
      return unauthorized();
    }
  } else if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  if (body.background) {
    const job = await enqueueMlJob({
      websiteId,
      modelType: 'traffic_forecasting',
      action,
      params: {
        startAt: body.startAt,
        endAt: body.endAt,
        granularity: body.granularity,
        horizon: body.horizon,
      },
      runner: () =>
        runForecastPipeline(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
          granularity: body.granularity,
          horizon: body.horizon,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await runForecastPipeline(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
    granularity: body.granularity,
    horizon: body.horizon,
  });
  return json(result as Record<string, unknown>);
}
