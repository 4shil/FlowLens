import { anomaliesActionSchema, anomaliesQuerySchema } from '@/lib/analytics-schema';
import {
  type MlEvaluationReport,
  type MlModelMetadata,
  type MlPrediction,
  runMlCli,
} from '@/lib/ml-bridge';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canUpdateWebsite, canViewWebsiteSection } from '@/permissions';
import {
  getWebsiteSessionAnomalies,
  getWebsiteSessionTracesForML,
  upsertWebsiteSessionAnomalies,
} from '@/queries/sql/anomalies/sessionAnomalies';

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

  const [anomaliesData, modelStatus] = await Promise.all([
    getWebsiteSessionAnomalies(websiteId, filters.startDate, filters.endDate, {
      classification: query.classification,
      search: query.search,
    }),
    runMlCli<MlModelMetadata>({ action: 'status', websiteId }),
  ]);

  return json({
    ...anomaliesData,
    modelStatus,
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

  if (action === 'evaluate') {
    const evaluation = await runMlCli<MlEvaluationReport>({
      action: 'evaluate',
      websiteId,
      contamination: body.contamination ?? 0.08,
    });
    return json({ evaluation });
  }

  const endDate = body.endAt ? new Date(Number(body.endAt)) : new Date();
  const startDate = body.startAt
    ? new Date(Number(body.startAt))
    : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

  const sessions = await getWebsiteSessionTracesForML(websiteId, startDate, endDate);

  if (action === 'train' || action === 'retrain') {
    const modelStatus = await runMlCli<MlModelMetadata>({
      action,
      websiteId,
      sessions,
      contamination: body.contamination ?? 0.08,
    });
    return json({ modelStatus, sessionCount: sessions.length });
  }

  // action === 'analyze'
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
    sessions,
  });

  if (predResult.status !== 'ok' || !predResult.predictions) {
    return json({
      status: predResult.status,
      message: predResult.message || 'Model requires training before analyzing sessions.',
      analyzedCount: 0,
    });
  }

  const analyzedCount = await upsertWebsiteSessionAnomalies(websiteId, predResult.predictions);

  return json({
    status: 'ok',
    modelVersion: predResult.model_version,
    analyzedAt: predResult.analyzed_at,
    inferenceLatencyMs: predResult.inference_latency_ms,
    analyzedCount,
  });
}
