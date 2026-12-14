import { z } from 'zod';
import { analyticsSchema } from '@/lib/analytics-schema';
import { uuid } from '@/lib/crypto';
import { type MlModelMetadata, runMlCli } from '@/lib/ml-bridge';
import { enqueueMlJob, listWebsiteMlJobs, upsertMlModelState } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import { getWebsiteSessionTracesForML } from '@/queries/sql/anomalies/sessionAnomalies';

const conversionQuerySchema = analyticsSchema({});

const conversionActionSchema = z.object({
  action: z.enum([
    'train',
    'retrain',
    'predict',
    'evaluate',
    'save_goal',
    'delete_goal',
    'toggle_goal',
  ]),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  goalId: z.string().optional(),
  name: z.string().min(1).max(120).optional(),
  goalType: z.enum(['event', 'url']).optional(),
  targetValue: z.string().min(1).max(300).optional(),
  isActive: z.boolean().optional(),
  background: z.boolean().optional(),
});

export async function runConversionPipeline(
  websiteId: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: { startAt?: number; endAt?: number } = {},
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli({
      action: 'evaluate',
      websiteId,
      modelType: 'conversion_prediction',
    });
    return { evaluation };
  }

  const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
  const startDate = options.startAt
    ? new Date(Number(options.startAt))
    : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [sessions, goals] = await Promise.all([
    getWebsiteSessionTracesForML(websiteId, startDate, endDate),
    prisma.client.mlConversionGoal.findMany({
      where: { websiteId, isActive: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  if (action === 'train' || action === 'retrain') {
    const result = await runMlCli<
      MlModelMetadata & {
        feature_importances?: unknown[];
        funnel_insights?: unknown[];
        session_predictions?: Array<{
          session_id: string;
          conversion_probability: number;
          actual_converted: number;
        }>;
      }
    >({
      action,
      websiteId,
      modelType: 'conversion_prediction',
      sessions,
      goals: goals.map(g => ({
        id: g.id,
        name: g.name,
        goalType: g.goalType,
        targetValue: g.targetValue,
        isActive: g.isActive,
      })),
    });

    await upsertMlModelState(websiteId, 'conversion_prediction', {
      ...result,
      status: result.status || 'error',
    }).catch(() => undefined);

    if (result.status === 'trained') {
      await prisma.client.mlPredictionSnapshot.upsert({
        where: {
          websiteId_modelType_scopeKey: {
            websiteId,
            modelType: 'conversion_prediction',
            scopeKey: 'default',
          },
        },
        create: {
          id: uuid(),
          websiteId,
          modelType: 'conversion_prediction',
          scopeKey: 'default',
          modelVersion: result.model_version || 'rf-conv-v1',
          payload: {
            feature_importances: result.feature_importances || [],
            funnel_insights: result.funnel_insights || [],
            session_predictions: (result.session_predictions || []).slice(0, 200),
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
        update: {
          modelVersion: result.model_version || 'rf-conv-v1',
          payload: {
            feature_importances: result.feature_importances || [],
            funnel_insights: result.funnel_insights || [],
            session_predictions: (result.session_predictions || []).slice(0, 200),
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
      });

      for (const sp of (result.session_predictions || []).slice(0, 200)) {
        if (!sp.session_id) continue;
        await prisma.client.mlSessionProfile.upsert({
          where: { websiteId_sessionId: { websiteId, sessionId: sp.session_id } },
          create: {
            id: uuid(),
            websiteId,
            sessionId: sp.session_id,
            conversionProbability: sp.conversion_probability,
          },
          update: {
            conversionProbability: sp.conversion_probability,
          },
        });
      }
    }

    return { modelStatus: result, sessionCount: sessions.length };
  }

  // predict
  const pred = await runMlCli<{
    status: string;
    model_version?: string;
    inference_latency_ms?: number;
    feature_importances?: unknown[];
    funnel_insights?: unknown[];
    evaluation_metrics?: Record<string, unknown>;
    predictions?: Array<{
      session_id: string;
      conversion_probability: number;
      actual_converted: number;
    }>;
  }>({
    action: 'predict',
    websiteId,
    modelType: 'conversion_prediction',
    sessions,
  });

  if (pred.status === 'ok') {
    await upsertMlModelState(websiteId, 'conversion_prediction', {
      status: 'trained',
      model_version: pred.model_version,
      inferenceLatencyMs: pred.inference_latency_ms,
    }).catch(() => undefined);

    for (const sp of (pred.predictions || []).slice(0, 200)) {
      if (!sp.session_id) continue;
      await prisma.client.mlSessionProfile.upsert({
        where: { websiteId_sessionId: { websiteId, sessionId: sp.session_id } },
        create: {
          id: uuid(),
          websiteId,
          sessionId: sp.session_id,
          conversionProbability: sp.conversion_probability,
        },
        update: {
          conversionProbability: sp.conversion_probability,
        },
      });
    }
  }

  return pred;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, conversionQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  await getQueryFilters(query, websiteId);

  const [modelStatus, snapshot, goals, jobs] = await Promise.all([
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'conversion_prediction' }),
    prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'conversion_prediction',
          scopeKey: 'default',
        },
      },
    }),
    prisma.client.mlConversionGoal.findMany({
      where: { websiteId },
      orderBy: { createdAt: 'asc' },
    }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  const payload = (snapshot?.payload as Record<string, unknown>) || {};
  return json({
    modelStatus,
    goals: goals.map(g => ({
      id: g.id,
      name: g.name,
      goalType: g.goalType,
      targetValue: g.targetValue,
      isActive: g.isActive,
    })),
    featureImportances: (payload.feature_importances as unknown[]) || [],
    funnelInsights: (payload.funnel_insights as unknown[]) || [],
    sessionPredictions: (payload.session_predictions as unknown[]) || [],
    metrics: (snapshot?.metrics as Record<string, unknown>) || modelStatus?.evaluation_metrics || null,
    computedAt: snapshot?.computedAt?.toISOString() || modelStatus?.trained_at || null,
    jobs: jobs.filter(j => j.modelType === 'conversion_prediction'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, conversionActionSchema);
  if (error) return error();

  const { websiteId } = await params;
  const action = body.action;

  if (
    action === 'train' ||
    action === 'retrain' ||
    action === 'save_goal' ||
    action === 'delete_goal' ||
    action === 'toggle_goal'
  ) {
    if (!(await canUpdateWebsite(auth, websiteId))) {
      return unauthorized();
    }
  } else if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  if (action === 'save_goal') {
    if (!body.name || !body.goalType || !body.targetValue) {
      return badRequest({ message: 'Goal name, goalType, and targetValue are required.' });
    }
    const created = await prisma.client.mlConversionGoal.create({
      data: {
        id: uuid(),
        websiteId,
        name: body.name.trim(),
        goalType: body.goalType,
        targetValue: body.targetValue.trim(),
        isActive: body.isActive ?? true,
      },
    });
    return json({ goal: created });
  }

  if (action === 'delete_goal') {
    if (!body.goalId) return badRequest({ message: 'goalId is required.' });
    await prisma.client.mlConversionGoal.deleteMany({
      where: { id: body.goalId, websiteId },
    });
    return json({ deleted: true });
  }

  if (action === 'toggle_goal') {
    if (!body.goalId) return badRequest({ message: 'goalId is required.' });
    await prisma.client.mlConversionGoal.updateMany({
      where: { id: body.goalId, websiteId },
      data: { isActive: body.isActive ?? true },
    });
    return json({ updated: true });
  }

  if (body.background) {
    const job = await enqueueMlJob({
      websiteId,
      modelType: 'conversion_prediction',
      action,
      params: { startAt: body.startAt, endAt: body.endAt },
      runner: () =>
        runConversionPipeline(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await runConversionPipeline(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
  });
  return json(result as Record<string, unknown>);
}
