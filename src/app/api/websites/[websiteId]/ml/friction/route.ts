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

const frictionQuerySchema = analyticsSchema({});

const frictionActionSchema = z.object({
  action: z.enum(['train', 'retrain', 'predict', 'evaluate']),
  startAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  endAt: z.coerce.number().int().min(0).max(8640000000000000).optional(),
  background: z.boolean().optional(),
});

async function getErrorTelemetryForFriction(websiteId: string, startDate: Date, endDate: Date) {
  try {
    const [byPageRows, bySessionRows] = await Promise.all([
      prisma.rawQuery(
        `
        select url_path as "urlPath", count(*) as "cnt"
        from error_event
        where website_id = {{websiteId::uuid}}
          and created_at between {{startDate}} and {{endDate}}
        group by url_path
        `,
        { websiteId, startDate, endDate },
        'getErrorCountsByPageForFriction',
      ) as Promise<Array<{ urlPath: string; cnt: number }>>,
      prisma.rawQuery(
        `
        select session_id as "sessionId", count(*) as "cnt"
        from error_event
        where website_id = {{websiteId::uuid}}
          and created_at between {{startDate}} and {{endDate}}
        group by session_id
        `,
        { websiteId, startDate, endDate },
        'getErrorCountsBySessionForFriction',
      ) as Promise<Array<{ sessionId: string; cnt: number }>>,
    ]);

    const errorCountsByPage: Record<string, number> = {};
    for (const r of byPageRows || []) {
      if (r.urlPath) errorCountsByPage[r.urlPath] = Number(r.cnt) || 0;
    }
    const errorCountsBySession: Record<string, number> = {};
    for (const r of bySessionRows || []) {
      if (r.sessionId) errorCountsBySession[r.sessionId] = Number(r.cnt) || 0;
    }
    return { errorCountsByPage, errorCountsBySession };
  } catch {
    return { errorCountsByPage: {}, errorCountsBySession: {} };
  }
}

export async function runFrictionPipeline(
  websiteId: string,
  action: 'train' | 'retrain' | 'predict' | 'evaluate',
  options: { startAt?: number; endAt?: number } = {},
) {
  if (action === 'evaluate') {
    const evaluation = await runMlCli({
      action: 'evaluate',
      websiteId,
      modelType: 'ux_friction',
    });
    return { evaluation };
  }

  const endDate = options.endAt ? new Date(Number(options.endAt)) : new Date();
  const startDate = options.startAt
    ? new Date(Number(options.startAt))
    : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [rawSessions, errTelemetry] = await Promise.all([
    getWebsiteSessionTracesForML(websiteId, startDate, endDate),
    getErrorTelemetryForFriction(websiteId, startDate, endDate),
  ]);

  const sessions = rawSessions.map(s => ({
    ...s,
    recordedErrorCount: errTelemetry.errorCountsBySession[s.sessionId] || 0,
  }));

  if (action === 'train' || action === 'retrain') {
    const result = await runMlCli<
      MlModelMetadata & {
        methodology_note?: string;
        summary?: Record<string, unknown>;
        pages?: unknown[];
        problematic_paths?: unknown[];
        session_scores?: Array<{
          session_id: string;
          friction_score: number;
          indicators: unknown[];
        }>;
      }
    >({
      action,
      websiteId,
      modelType: 'ux_friction',
      sessions,
      errorCountsByPage: errTelemetry.errorCountsByPage,
    });

    await upsertMlModelState(websiteId, 'ux_friction', {
      ...result,
      status: result.status || 'error',
    }).catch(() => undefined);

    if (result.status === 'trained') {
      await prisma.client.mlPredictionSnapshot.upsert({
        where: {
          websiteId_modelType_scopeKey: {
            websiteId,
            modelType: 'ux_friction',
            scopeKey: 'default',
          },
        },
        create: {
          id: uuid(),
          websiteId,
          modelType: 'ux_friction',
          scopeKey: 'default',
          modelVersion: result.model_version || 'friction-v1',
          payload: {
            methodology_note: result.methodology_note,
            summary: result.summary || {},
            pages: result.pages || [],
            problematic_paths: result.problematic_paths || [],
            session_scores: (result.session_scores || []).slice(0, 200),
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
        update: {
          modelVersion: result.model_version || 'friction-v1',
          payload: {
            methodology_note: result.methodology_note,
            summary: result.summary || {},
            pages: result.pages || [],
            problematic_paths: result.problematic_paths || [],
            session_scores: (result.session_scores || []).slice(0, 200),
          } as any,
          metrics: (result.evaluation_metrics || {}) as any,
          computedAt: new Date(),
        },
      });

      for (const sc of (result.session_scores || []).slice(0, 200)) {
        if (!sc.session_id) continue;
        await prisma.client.mlSessionProfile.upsert({
          where: { websiteId_sessionId: { websiteId, sessionId: sc.session_id } },
          create: {
            id: uuid(),
            websiteId,
            sessionId: sc.session_id,
            frictionScore: sc.friction_score,
            frictionIndicators: sc.indicators as any,
          },
          update: {
            frictionScore: sc.friction_score,
            frictionIndicators: sc.indicators as any,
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
    methodology_note?: string;
    pages?: unknown[];
    problematic_paths?: unknown[];
    session_scores?: Array<{
      session_id: string;
      friction_score: number;
      indicators: unknown[];
    }>;
  }>({
    action: 'predict',
    websiteId,
    modelType: 'ux_friction',
    sessions,
    errorCountsByPage: errTelemetry.errorCountsByPage,
  });

  if (pred.status === 'ok') {
    await upsertMlModelState(websiteId, 'ux_friction', {
      status: 'trained',
      model_version: pred.model_version,
      inferenceLatencyMs: pred.inference_latency_ms,
    }).catch(() => undefined);

    for (const sc of (pred.session_scores || []).slice(0, 200)) {
      if (!sc.session_id) continue;
      await prisma.client.mlSessionProfile.upsert({
        where: { websiteId_sessionId: { websiteId, sessionId: sc.session_id } },
        create: {
          id: uuid(),
          websiteId,
          sessionId: sc.session_id,
          frictionScore: sc.friction_score,
          frictionIndicators: sc.indicators as any,
        },
        update: {
          frictionScore: sc.friction_score,
          frictionIndicators: sc.indicators as any,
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
  const { auth, query, error } = await parseRequest(request, frictionQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  await getQueryFilters(query, websiteId);

  const [modelStatus, snapshot, jobs] = await Promise.all([
    runMlCli<MlModelMetadata>({ action: 'status', websiteId, modelType: 'ux_friction' }),
    prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId,
          modelType: 'ux_friction',
          scopeKey: 'default',
        },
      },
    }),
    listWebsiteMlJobs(websiteId, 10).catch(() => []),
  ]);

  const payload = (snapshot?.payload as Record<string, unknown>) || {};
  return json({
    modelStatus,
    methodologyNote:
      (payload.methodology_note as string) ||
      'Scores measure observed behavioral friction indicators rather than confirmed user frustration.',
    summary: (payload.summary as Record<string, unknown>) || null,
    pages: (payload.pages as unknown[]) || [],
    problematicPaths: (payload.problematic_paths as unknown[]) || [],
    sessionScores: (payload.session_scores as unknown[]) || [],
    metrics: (snapshot?.metrics as Record<string, unknown>) || modelStatus?.evaluation_metrics || null,
    computedAt: snapshot?.computedAt?.toISOString() || modelStatus?.trained_at || null,
    jobs: jobs.filter(j => j.modelType === 'ux_friction'),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, frictionActionSchema);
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
      modelType: 'ux_friction',
      action,
      params: { startAt: body.startAt, endAt: body.endAt },
      runner: () =>
        runFrictionPipeline(websiteId, action, {
          startAt: body.startAt,
          endAt: body.endAt,
        }),
    });
    return json({ status: 'queued', job }, { status: 202 });
  }

  const result = await runFrictionPipeline(websiteId, action, {
    startAt: body.startAt,
    endAt: body.endAt,
  });
  return json(result as Record<string, unknown>);
}
