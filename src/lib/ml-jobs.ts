import { uuid } from '@/lib/crypto';
import { type MlModelMetadata, type MlModelType, runMlCli } from '@/lib/ml-bridge';
import prisma from '@/lib/prisma';

export interface MlJobRecord {
  id: string;
  websiteId: string;
  modelType: string;
  action: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  params?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
  error?: string | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

const activeQueueMap = new Map<string, Promise<void>>();

export async function upsertMlModelState(
  websiteId: string,
  modelType: MlModelType | string,
  meta: Partial<MlModelMetadata> & {
    status: string;
    inferenceLatencyMs?: number;
    config?: Record<string, unknown>;
    metrics?: Record<string, unknown>;
    lastError?: string | null;
  },
) {
  await prisma.client.mlModelState.upsert({
    where: {
      websiteId_modelType: { websiteId, modelType },
    },
    create: {
      id: uuid(),
      websiteId,
      modelType,
      status: meta.status,
      modelVersion: meta.model_version ?? null,
      sampleCount: meta.sample_count ?? 0,
      trainingDurationMs: meta.training_duration_ms ?? null,
      inferenceLatencyMs: meta.inferenceLatencyMs ?? meta.inference_latency_ms ?? null,
      metrics: (meta.metrics ?? meta.evaluation_metrics ?? meta.training_summary ?? null) as any,
      config: (meta.config ?? meta.default_config ?? null) as any,
      lastTrainedAt: meta.trained_at ? new Date(meta.trained_at) : null,
      lastError: meta.lastError ?? null,
    },
    update: {
      status: meta.status,
      ...(meta.model_version !== undefined && { modelVersion: meta.model_version }),
      ...(meta.sample_count !== undefined && { sampleCount: meta.sample_count }),
      ...(meta.training_duration_ms !== undefined && {
        trainingDurationMs: meta.training_duration_ms,
      }),
      ...(meta.inferenceLatencyMs !== undefined && {
        inferenceLatencyMs: meta.inferenceLatencyMs,
      }),
      ...(meta.metrics !== undefined && { metrics: meta.metrics as any }),
      ...(meta.config !== undefined && { config: meta.config as any }),
      ...(meta.trained_at && { lastTrainedAt: new Date(meta.trained_at) }),
      ...(meta.lastError !== undefined && { lastError: meta.lastError }),
    },
  });
}

export async function listWebsiteMlJobs(websiteId: string, limit = 20): Promise<MlJobRecord[]> {
  const rows = await prisma.client.mlJob.findMany({
    where: { websiteId },
    orderBy: { createdAt: 'desc' },
    take: Math.min(50, Math.max(1, limit)),
  });

  return rows.map(row => ({
    id: row.id,
    websiteId: row.websiteId,
    modelType: row.modelType,
    action: row.action,
    status: row.status as MlJobRecord['status'],
    params: (row.params as Record<string, unknown> | null) ?? null,
    result: (row.result as Record<string, unknown> | null) ?? null,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  }));
}

/**
 * Enqueues a non-blocking background ML task serialized per (websiteId, modelType)
 * so analytics endpoints return immediately without stalling HTTP workers.
 */
export async function enqueueMlJob(options: {
  websiteId: string;
  modelType: MlModelType | string;
  action: 'train' | 'retrain' | 'predict' | 'evaluate';
  params?: Record<string, unknown>;
  runner: () => Promise<Record<string, unknown>>;
}): Promise<MlJobRecord> {
  const jobId = uuid();
  const created = await prisma.client.mlJob.create({
    data: {
      id: jobId,
      websiteId: options.websiteId,
      modelType: options.modelType,
      action: options.action,
      status: 'queued',
      params: (options.params ?? {}) as any,
    },
  });

  const queueKey = `${options.websiteId}:${options.modelType}`;
  const prev = activeQueueMap.get(queueKey) ?? Promise.resolve();

  const next = prev
    .catch(() => undefined)
    .then(async () => {
      await prisma.client.mlJob.update({
        where: { id: jobId },
        data: { status: 'running', startedAt: new Date() },
      });

      try {
        const result = await options.runner();
        await prisma.client.mlJob.update({
          where: { id: jobId },
          data: {
            status: 'completed',
            result: result as any,
            completedAt: new Date(),
          },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Background ML job failed';
        await prisma.client.mlJob.update({
          where: { id: jobId },
          data: {
            status: 'failed',
            error: message,
            completedAt: new Date(),
          },
        });
      }
    });

  activeQueueMap.set(queueKey, next);
  next.finally(() => {
    if (activeQueueMap.get(queueKey) === next) {
      activeQueueMap.delete(queueKey);
    }
  });

  return {
    id: created.id,
    websiteId: created.websiteId,
    modelType: created.modelType,
    action: created.action,
    status: 'queued',
    params: (created.params as Record<string, unknown> | null) ?? null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function fetchAllModelsStatus(websiteId: string) {
  const [cliResult, dbStates, recentJobs] = await Promise.all([
    runMlCli<{ status: string; models?: MlModelMetadata[] }>({
      action: 'models_status',
      websiteId,
    }),
    prisma.client.mlModelState.findMany({ where: { websiteId } }),
    listWebsiteMlJobs(websiteId, 15),
  ]);

  const dbByType = new Map(dbStates.map(s => [s.modelType, s]));
  const models = (cliResult?.models || []).map(m => {
    const db = m.model_type ? dbByType.get(m.model_type) : undefined;
    const activeJob = recentJobs.find(
      j => j.modelType === m.model_type && (j.status === 'queued' || j.status === 'running'),
    );
    return {
      ...m,
      inference_latency_ms: m.inference_latency_ms ?? db?.inferenceLatencyMs ?? undefined,
      active_job: activeJob ?? null,
    };
  });

  return {
    models,
    jobs: recentJobs,
  };
}
