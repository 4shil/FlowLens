import { anomaliesActionSchema, anomaliesQuerySchema } from '@/lib/analytics-schema';
import {
  type MlEvaluationReport,
  type MlModelMetadata,
  type MlPrediction,
  runMlCli,
} from '@/lib/ml-bridge';
import { enqueueMlJob, listWebsiteMlJobs, upsertMlModelState } from '@/lib/ml-jobs';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import {
  getWebsiteSessionAnomalies,
  getWebsiteSessionTracesForML,
  upsertWebsiteSessionAnomalies,
} from '@/queries/sql/anomalies/sessionAnomalies';

async function executeAnomalyAction(
  websiteId: string,
  action: 'train' | 'retrain' | 'analyze' | 'evaluate',
  options: { startAt?: number; endAt?: number; contamination?: number },
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli<MlEvaluationReport>({
      action: 'evaluate',
      websiteId,
      contamination: options.contamination ?? 0.08,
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
      modelType: 'anomaly_detection',
      sessions,
      contamination: options.contamination ?? 0.08,
    });
    await upsertMlModelState(websiteId, 'anomaly_detection', {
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
    modelType: 'anomaly_detection',
    sessions,
  });

  if (predResult.status !== 'ok' || !predResult.predictions) {
    return {
      status: predResult.status,
      message: predResult.message || 'Model requires training before analyzing sessions.',
      analyzedCount: 0,
    };
  }

  const analyzedCount = await upsertWebsiteSessionAnomalies(websiteId, predResult.predictions);
  await upsertMlModelState(websiteId, 'anomaly_detection', {
    status: 'trained',
    model_version: predResult.model_version,
    inferenceLatencyMs: predResult.inference_latency_ms,
  }).catch(() => undefined);

  return {
    status: 'ok',
    modelVersion: predResult.model_version,
    analyzedAt: predResult.analyzed_at,
    inferenceLatencyMs: predResult.inference_latency_ms,
    analyzedCount,
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, anomaliesQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);

  const [anomaliesData, modelStatus, jobs] = await Promise.all([
    getWebsiteSessionAnomalies(websiteId, filters.startDate, filters.endDate, {
      classification: query.classification,
      search: query.search,
    }),
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'anomaly_detection' }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  return json({
    ...anomaliesData,
    modelStatus,
    jobs: jobs.filter(j => j.modelType === 'anomaly_detection'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, anomaliesActionSchema);
  if (error) return error();

  const { websiteId } = await params;
  const action = body.action as 'train' | 'retrain' | 'analyze' | 'evaluate';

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
      modelType: 'anomaly_detection',
      action: action === 'analyze' ? 'predict' : action,
      params: {
        startAt: body.startAt,
        endAt: body.endAt,
        contamination: body.contamination ?? 0.08,
      },
      runner: () =>
        executeAnomalyAction(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
          contamination: body.contamination,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await executeAnomalyAction(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
    contamination: body.contamination,
  });
  return json(result);
}
