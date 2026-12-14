import { z } from 'zod';
import { uuid } from '@/lib/crypto';
import { type MlModelMetadata, runMlCli } from '@/lib/ml-bridge';
import { enqueueMlJob, listWebsiteMlJobs, upsertMlModelState } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import { getWebsiteSessionTracesForML } from '@/queries/sql/anomalies/sessionAnomalies';
import { analyticsSchema } from '@/lib/analytics-schema';

const clustersQuerySchema = analyticsSchema({});

const clustersActionSchema = z.object({
  action: z.enum(['train', 'retrain', 'predict', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  minK: z.coerce.number().int().min(2).max(8).optional(),
  maxK: z.coerce.number().int().min(2).max(10).optional(),
  background: z.boolean().optional(),
});

export async function runClusteringPipeline(
  websiteId: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: { startAt?: number; endAt?: number; minK?: number; maxK?: number } = {},
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli({
      action: 'evaluate',
      websiteId,
      modelType: 'clustering',
    });
    return { evaluation };
  }

  const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
  const startDate = options.startAt
    ? new Date(Number(options.startAt))
    : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sessions = await getWebsiteSessionTracesForML(websiteId, startDate, endDate);

  if (action === 'train' || action === 'retrain') {
    const result = await runMlCli<
      MlModelMetadata & {
        cluster_profiles?: unknown[];
        points?: Array<{
          session_id: string;
          cluster_id: number;
          cluster_label: string;
          pca_x: number;
          pca_y: number;
        }>;
        behavioral_trends?: unknown[];
        pca_explained_variance?: number[];
      }
    >({
      action,
      websiteId,
      modelType: 'clustering',
      sessions,
      minK: options.minK ?? 2,
      maxK: options.maxK ?? 6,
    });

    await upsertMlModelState(websiteId, 'clustering', {
      ...result,
      status: result.status || 'error',
    }).catch(() => undefined);

    if (result.status === 'trained') {
      await prisma.client.mlPredictionSnapshot.upsert({
        where: {
          websiteId_modelType_scopeKey: {
            websiteId,
            modelType: 'clustering',
            scopeKey: 'default',
          },
        },
        create: {
          id: uuid(),
          websiteId,
          modelType: 'clustering',
          scopeKey: 'default',
          modelVersion: result.model_version || 'kmeans-v1',
          payload: {
            cluster_profiles: result.cluster_profiles || [],
            points: result.points || [],
            behavioral_trends: result.behavioral_trends || [],
            pca_explained_variance: result.pca_explained_variance || [],
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
        update: {
          modelVersion: result.model_version || 'kmeans-v1',
          payload: {
            cluster_profiles: result.cluster_profiles || [],
            points: result.points || [],
            behavioral_trends: result.behavioral_trends || [],
            pca_explained_variance: result.pca_explained_variance || [],
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
      });

      for (const pt of result.points || []) {
        if (!pt.session_id) continue;
        await prisma.client.mlSessionProfile.upsert({
          where: {
            websiteId_sessionId: { websiteId, sessionId: pt.session_id },
          },
          create: {
            id: uuid(),
            websiteId,
            sessionId: pt.session_id,
            clusterId: pt.cluster_id,
            clusterLabel: pt.cluster_label,
            pcaX: pt.pca_x,
            pcaY: pt.pca_y,
          },
          update: {
            clusterId: pt.cluster_id,
            clusterLabel: pt.cluster_label,
            pcaX: pt.pca_x,
            pcaY: pt.pca_y,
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
    cluster_profiles?: unknown[];
    evaluation_metrics?: Record<string, unknown>;
    behavioral_trends?: unknown[];
    assignments?: Array<{
      session_id: string;
      cluster_id: number;
      cluster_label: string;
      pca_x: number;
      pca_y: number;
      features?: Record<string, number>;
    }>;
  }>({
    action: 'predict',
    websiteId,
    modelType: 'clustering',
    sessions,
  });

  if (pred.status === 'ok' && pred.assignments) {
    await upsertMlModelState(websiteId, 'clustering', {
      status: 'trained',
      model_version: pred.model_version,
      inferenceLatencyMs: pred.inference_latency_ms,
    }).catch(() => undefined);

    for (const a of pred.assignments) {
      if (!a.session_id) continue;
      await prisma.client.mlSessionProfile.upsert({
        where: {
          websiteId_sessionId: { websiteId, sessionId: a.session_id },
        },
        create: {
          id: uuid(),
          websiteId,
          sessionId: a.session_id,
          clusterId: a.cluster_id,
          clusterLabel: a.cluster_label,
          pcaX: a.pca_x,
          pcaY: a.pca_y,
        },
        update: {
          clusterId: a.cluster_id,
          clusterLabel: a.cluster_label,
          pcaX: a.pca_x,
          pcaY: a.pca_y,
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
  const { auth, query, error } = await parseRequest(request, clustersQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  await getQueryFilters(query, websiteId);

  const [modelStatus, snapshot, sessionProfiles, jobs] = await Promise.all([
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'clustering' }),
    prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'clustering',
          scopeKey: 'default',
        },
      },
    }),
    prisma.client.mlSessionProfile.findMany({
      where: { websiteId, clusterId: { not: null } },
      orderBy: { updatedAt: 'desc' },
      take: 400,
    }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  const payload = (snapshot?.payload as Record<string, unknown>) || {};
  return json({
    modelStatus,
    clusterProfiles: (payload.cluster_profiles as unknown[]) || [],
    points: (payload.points as unknown[]) || [],
    behavioralTrends: (payload.behavioral_trends as unknown[]) || [],
    pcaExplainedVariance: (payload.pca_explained_variance as number[]) || [],
    metrics: (snapshot?.metrics as Record<string, unknown>) || modelStatus?.evaluation_metrics || null,
    computedAt: snapshot?.computedAt?.toISOString() || modelStatus?.trained_at || null,
    sessionProfiles: sessionProfiles.map(sp => ({
      sessionId: sp.sessionId,
      clusterId: sp.clusterId,
      clusterLabel: sp.clusterLabel,
      pcaX: sp.pcaX,
      pcaY: sp.pcaY,
    })),
    jobs: jobs.filter(j => j.modelType === 'clustering'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, clustersActionSchema);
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
      modelType: 'clustering',
      action,
      params: { startAt: body.startAt, endAt: body.endAt, minK: body.minK, maxK: body.maxK },
      runner: () =>
        runClusteringPipeline(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
          minK: body.minK,
          maxK: body.maxK,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await runClusteringPipeline(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
    minK: body.minK,
    maxK: body.maxK,
  });
  return json(result as Record<string, unknown>);
}
