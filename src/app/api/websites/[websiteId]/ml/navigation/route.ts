import { z } from 'zod';
import { analyticsSchema } from '@/lib/analytics-schema';
import { uuid } from '@/lib/crypto';
import { type MlModelMetadata, runMlCli } from '@/lib/ml-bridge';
import { enqueueMlJob, listWebsiteMlJobs, upsertMlModelState } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import { getWebsiteSessionTracesForML } from '@/queries/sql/anomalies/sessionAnomalies';

const navigationQuerySchema = analyticsSchema({
  currentNode: z.string().max(500).optional(),
  prevNode: z.string().max(500).optional(),
  topK: z.coerce.number().int().min(1).max(10).optional(),
});

const navigationActionSchema = z.object({
  action: z.enum(['train', 'retrain', 'predict', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  currentNode: z.string().max(500).optional(),
  prevNode: z.string().max(500).optional(),
  smoothingAlpha: z.coerce.number().min(0.01).max(5).optional(),
  topK: z.coerce.number().int().min(1).max(10).optional(),
  background: z.boolean().optional(),
});

export async function runNavigationPipeline(
  websiteId: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: {
    startAt?: number;
    endAt?: number;
    currentNode?: string;
    prevNode?: string;
    smoothingAlpha?: number;
    topK?: number;
  } = {},
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli({
      action: 'evaluate',
      websiteId,
      modelType: 'navigation_prediction',
    });
    return { evaluation };
  }

  if (action === 'predict' && options.currentNode) {
    return runMlCli({
      action: 'predict',
      websiteId,
      modelType: 'navigation_prediction',
      currentNode: options.currentNode,
      prevNode: options.prevNode,
      topK: options.topK ?? 3,
    });
  }

  const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
  const startDate = options.startAt
    ? new Date(Number(options.startAt))
    : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sessions = await getWebsiteSessionTracesForML(websiteId, startDate, endDate);

  if (action === 'train' || action === 'retrain') {
    const result = await runMlCli<
      MlModelMetadata & {
        top_nodes?: unknown[];
        transition_probs?: Record<string, unknown[]>;
        entry_counts?: Record<string, number>;
      }
    >({
      action,
      websiteId,
      modelType: 'navigation_prediction',
      sessions,
      smoothingAlpha: options.smoothingAlpha ?? 0.5,
      topK: options.topK ?? 3,
    });

    await upsertMlModelState(websiteId, 'navigation_prediction', {
      ...result,
      status: result.status || 'error',
    }).catch(() => undefined);

    if (result.status === 'trained') {
      const predSummary = await runMlCli<{
        status: string;
        session_predictions?: Array<{
          session_id: string;
          predicted_next: unknown[];
        }>;
        deviations?: unknown[];
      }>({
        action: 'predict',
        websiteId,
        modelType: 'navigation_prediction',
        sessions: sessions.slice(0, 200),
        topK: options.topK ?? 3,
      });

      await prisma.client.mlPredictionSnapshot.upsert({
        where: {
          websiteId_modelType_scopeKey: {
            websiteId,
            modelType: 'navigation_prediction',
            scopeKey: 'default',
          },
        },
        create: {
          id: uuid(),
          websiteId,
          modelType: 'navigation_prediction',
          scopeKey: 'default',
          modelVersion: result.model_version || 'markov-v1',
          payload: {
            top_nodes: result.top_nodes || [],
            transition_probs: result.transition_probs || {},
            entry_counts: result.entry_counts || {},
            deviations: predSummary?.deviations || [],
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
        update: {
          modelVersion: result.model_version || 'markov-v1',
          payload: {
            top_nodes: result.top_nodes || [],
            transition_probs: result.transition_probs || {},
            entry_counts: result.entry_counts || {},
            deviations: predSummary?.deviations || [],
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
      });

      for (const sp of predSummary?.session_predictions || []) {
        if (!sp.session_id) continue;
        await prisma.client.mlSessionProfile.upsert({
          where: {
            websiteId_sessionId: { websiteId, sessionId: sp.session_id },
          },
          create: {
            id: uuid(),
            websiteId,
            sessionId: sp.session_id,
            predictedNext: sp.predicted_next as any,
          },
          update: {
            predictedNext: sp.predicted_next as any,
          },
        });
      }
    }

    return { modelStatus: result, sessionCount: sessions.length };
  }

  const pred = await runMlCli<{
    status: string;
    model_version?: string;
    inference_latency_ms?: number;
    session_predictions?: Array<{ session_id: string; predicted_next: unknown[] }>;
    deviations?: unknown[];
  }>({
    action: 'predict',
    websiteId,
    modelType: 'navigation_prediction',
    sessions,
    topK: options.topK ?? 3,
  });

  if (pred.status === 'ok') {
    await upsertMlModelState(websiteId, 'navigation_prediction', {
      status: 'trained',
      model_version: pred.model_version,
      inferenceLatencyMs: pred.inference_latency_ms,
    }).catch(() => undefined);

    for (const sp of (pred.session_predictions || []).slice(0, 200)) {
      if (!sp.session_id) continue;
      await prisma.client.mlSessionProfile.upsert({
        where: {
          websiteId_sessionId: { websiteId, sessionId: sp.session_id },
        },
        create: {
          id: uuid(),
          websiteId,
          sessionId: sp.session_id,
          predictedNext: sp.predicted_next as any,
        },
        update: {
          predictedNext: sp.predicted_next as any,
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
  const { auth, query, error } = await parseRequest(request, navigationQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'journeys'))) {
    return unauthorized();
  }

  if (query.currentNode) {
    const nodePred = await runMlCli({
      action: 'predict',
      websiteId,
      modelType: 'navigation_prediction',
      currentNode: query.currentNode,
      prevNode: query.prevNode,
      topK: query.topK ?? 3,
    });
    return json(nodePred);
  }

  await getQueryFilters(query, websiteId);

  const [modelStatus, snapshot, jobs] = await Promise.all([
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'navigation_prediction' }),
    prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'navigation_prediction',
          scopeKey: 'default',
        },
      },
    }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  const payload = (snapshot?.payload as Record<string, unknown>) || {};
  return json({
    modelStatus,
    topNodes: (payload.top_nodes as unknown[]) || [],
    transitionProbs: (payload.transition_probs as Record<string, unknown[]>) || {},
    entryCounts: (payload.entry_counts as Record<string, number>) || {},
    deviations: (payload.deviations as unknown[]) || [],
    metrics: (snapshot?.metrics as Record<string, unknown>) || modelStatus?.evaluation_metrics || null,
    computedAt: snapshot?.computedAt?.toISOString() || modelStatus?.trained_at || null,
    jobs: jobs.filter(j => j.modelType === 'navigation_prediction'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, navigationActionSchema);
  if (error) return error();

  const { websiteId } = await params;
  const action = body.action as 'train' | 'retrain' | 'predict' | 'evaluate';

  if (action === 'train' || action === 'retrain') {
    if (!(await canUpdateWebsite(auth, websiteId))) {
      return unauthorized();
    }
  } else if (!(await canViewWebsiteSection(auth, websiteId, 'journeys'))) {
    return unauthorized();
  }

  if (body.background) {
    const job = await enqueueMlJob({
      websiteId,
      modelType: 'navigation_prediction',
      action,
      params: { startAt: body.startAt, endAt: body.endAt },
      runner: () =>
        runNavigationPipeline(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
          currentNode: body.currentNode,
          prevNode: body.prevNode,
          smoothingAlpha: body.smoothingAlpha,
          topK: body.topK,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await runNavigationPipeline(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
    currentNode: body.currentNode,
    prevNode: body.prevNode,
    smoothingAlpha: body.smoothingAlpha,
    topK: body.topK,
  });
  return json(result as Record<string, unknown>);
}
