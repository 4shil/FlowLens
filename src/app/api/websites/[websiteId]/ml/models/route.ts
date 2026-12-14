import { mlModelsActionSchema } from '@/lib/analytics-schema';
import { type MlModelMetadata, type MlPrediction, runMlCli } from '@/lib/ml-bridge';
import { enqueueMlJob, fetchAllModelsStatus, upsertMlModelState } from '@/lib/ml-jobs';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import {
  getWebsiteSessionTracesForML,
  upsertWebsiteSessionAnomalies,
} from '@/queries/sql/anomalies/sessionAnomalies';
import { runClusteringPipeline } from '../clusters/route';
import { runConversionPipeline } from '../conversion/route';
import { runForecastPipeline } from '../forecast/route';
import { runFrictionPipeline } from '../friction/route';
import { runNavigationPipeline } from '../navigation/route';

async function executeModelAction(
  websiteId: string,
  modelType: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: { startAt?: number; endAt?: number; config?: Record<string, unknown> },
) {
  if (modelType === 'anomaly_detection') {
    if (action === 'evaluate') {
      const evaluation = await runMlCli({
        action: 'evaluate',
        websiteId,
        modelType,
        contamination: Number(options.config?.contamination ?? 0.08),
      });
      return { evaluation };
    }

    const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
    const startDate = options.startAt
      ? new Date(Number(options.startAt))
      : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sessions = await getWebsiteSessionTracesForML(websiteId, startDate, endDate);

    if (action === 'train' || action === 'retrain') {
      const modelStatus = await runMlCli<MlModelMetadata>({
        action,
        websiteId,
        modelType,
        sessions,
        contamination: Number(options.config?.contamination ?? 0.08),
      });
      await upsertMlModelState(websiteId, modelType, {
        ...modelStatus,
        status: modelStatus.status || 'error',
      }).catch(() => undefined);
      return { modelStatus, sessionCount: sessions.length };
    }

    const predResult = await runMlCli<{
      status: string;
      model_version?: string;
      analyzed_at?: string;
      inference_latency_ms?: number;
      message?: string;
      predictions?: MlPrediction[];
    }>({
      action: 'predict',
      websiteId,
      modelType,
      sessions,
    });
    if (predResult.status === 'ok' && predResult.predictions) {
      const analyzedCount = await upsertWebsiteSessionAnomalies(websiteId, predResult.predictions);
      await upsertMlModelState(websiteId, modelType, {
        status: 'trained',
        model_version: predResult.model_version,
        inferenceLatencyMs: predResult.inference_latency_ms,
      }).catch(() => undefined);
      return { ...predResult, analyzedCount };
    }
    return predResult;
  }

  if (modelType === 'clustering') {
    return runClusteringPipeline(websiteId, action, {
      startAt: options.startAt,
      endAt: options.endAt,
      minK: options.config?.minK ? Number(options.config.minK) : undefined,
      maxK: options.config?.maxK ? Number(options.config.maxK) : undefined,
    });
  }

  if (modelType === 'navigation_prediction') {
    return runNavigationPipeline(websiteId, action, {
      startAt: options.startAt,
      endAt: options.endAt,
      smoothingAlpha: options.config?.smoothingAlpha
        ? Number(options.config.smoothingAlpha)
        : undefined,
      topK: options.config?.topK ? Number(options.config.topK) : undefined,
    });
  }

  if (modelType === 'ux_friction') {
    return runFrictionPipeline(websiteId, action, {
      startAt: options.startAt,
      endAt: options.endAt,
    });
  }

  if (modelType === 'conversion_prediction') {
    return runConversionPipeline(websiteId, action, {
      startAt: options.startAt,
      endAt: options.endAt,
    });
  }

  if (modelType === 'traffic_forecasting') {
    return runForecastPipeline(websiteId, action, {
      startAt: options.startAt,
      endAt: options.endAt,
      granularity:
        options.config?.granularity === 'hour' || options.config?.granularity === 'day'
          ? options.config.granularity
          : 'auto',
      horizon: options.config?.horizon ? Number(options.config.horizon) : undefined,
    });
  }

  return runMlCli({
    action,
    websiteId,
    modelType,
    ...(options.config || {}),
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, error } = await parseRequest(request);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const statusPayload = await fetchAllModelsStatus(websiteId);
  return json(statusPayload);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, mlModelsActionSchema);
  if (error) return error();

  const { websiteId } = await params;
  const { modelType, action } = body;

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
      modelType,
      action,
      params: {
        startAt: body.startAt,
        endAt: body.endAt,
        config: body.config,
      },
      runner: () =>
        executeModelAction(websiteId, modelType, action, {
          startAt: body.startAt,
          endAt: body.endAt,
          config: body.config,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await executeModelAction(websiteId, modelType, action, {
    startAt: body.startAt,
    endAt: body.endAt,
    config: body.config,
  });
  return json(result);
}
