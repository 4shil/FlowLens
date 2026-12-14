import crypto from 'node:crypto';
import { z } from 'zod';
import { generateOrLoadAiBriefing } from '@/lib/ai/briefing';
import { getDecryptedAiConfig, isAiReady } from '@/lib/ai/config';
import { analyticsSchema } from '@/lib/analytics-schema';
import { computeBehavioralHealth } from '@/lib/intelligence-insights';
import { fetchAllModelsStatus } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteSessionAnomalies } from '@/queries/sql/anomalies/sessionAnomalies';

const briefingQuerySchema = analyticsSchema({});
const briefingPostSchema = z.object({
  startAt: z.coerce.number().int().optional(),
  endAt: z.coerce.number().int().optional(),
  forceRefresh: z.boolean().optional().default(true),
});

async function loadOverviewContext(websiteId: string, startDate: Date, endDate: Date) {
  const [anomaliesData, modelsStatus, snapshots, aiCfg] = await Promise.all([
    getWebsiteSessionAnomalies(websiteId, startDate, endDate, { limit: 200 }),
    fetchAllModelsStatus(websiteId),
    prisma.client.mlPredictionSnapshot.findMany({ where: { websiteId, scopeKey: 'default' } }),
    getDecryptedAiConfig(),
  ]);

  const byType = new Map(snapshots.map(s => [s.modelType, s]));
  const clusterSnap = byType.get('clustering');
  const navSnap = byType.get('navigation_prediction');
  const frictionSnap = byType.get('ux_friction');
  const convSnap = byType.get('conversion_prediction');
  const forecastSnap = byType.get('traffic_forecasting');

  const health = computeBehavioralHealth({
    anomalyRatePct: anomaliesData.summary.anomalyPercentage,
    totalAnalyzed: anomaliesData.summary.totalAnalyzed,
    meanFrictionScore:
      (frictionSnap?.metrics as any)?.mean_friction_score != null
        ? Number((frictionSnap?.metrics as any).mean_friction_score)
        : null,
    top3Accuracy:
      (navSnap?.metrics as any)?.top_3_accuracy != null
        ? Number((navSnap?.metrics as any).top_3_accuracy)
        : null,
    forecastDeviationCount: Array.isArray((forecastSnap?.payload as any)?.deviations)
      ? (forecastSnap?.payload as any).deviations.length
      : null,
    hasForecast: Boolean(forecastSnap),
  });

  const versionHash = crypto
    .createHash('sha1')
    .update(
      `${startDate.toISOString().slice(0, 10)}_${endDate.toISOString().slice(0, 10)}_${modelsStatus.models
        .map(m => `${m.model_type}:${m.model_version || '0'}`)
        .join('|')}`,
    )
    .digest('hex')
    .slice(0, 16);

  return {
    aiConfigured: isAiReady(aiCfg),
    scopeKey: versionHash,
    overview: {
      websiteId,
      health,
      models: modelsStatus.models,
      anomalies: { summary: anomaliesData.summary, records: anomaliesData.records },
      clustering: {
        profiles: (clusterSnap?.payload as any)?.cluster_profiles || [],
        metrics: (clusterSnap?.metrics as any) || {},
      },
      navigation: {
        deviations: (navSnap?.payload as any)?.deviations || [],
        metrics: (navSnap?.metrics as any) || {},
      },
      friction: {
        pages: (frictionSnap?.payload as any)?.pages || [],
        metrics: (frictionSnap?.metrics as any) || {},
      },
      conversion: {
        metrics: (convSnap?.metrics as any) || {},
        featureImportances: (convSnap?.payload as any)?.feature_importances || [],
      },
      forecasting: {
        deviations: (forecastSnap?.payload as any)?.deviations || [],
        method: (forecastSnap?.payload as any)?.method,
        isFallback: (forecastSnap?.payload as any)?.is_fallback,
      },
    },
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, briefingQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);
  const ctx = await loadOverviewContext(websiteId, filters.startDate, filters.endDate);
  const briefing = await generateOrLoadAiBriefing({
    websiteId,
    scopeKey: ctx.scopeKey,
    overview: ctx.overview,
    forceRefresh: false,
    allowExternalLlm: false,
  });

  return json({ briefing, aiConfigured: ctx.aiConfigured });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, briefingPostSchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters({ startAt: body.startAt, endAt: body.endAt }, websiteId);
  const ctx = await loadOverviewContext(websiteId, filters.startDate, filters.endDate);
  const briefing = await generateOrLoadAiBriefing({
    websiteId,
    scopeKey: ctx.scopeKey,
    overview: ctx.overview,
    forceRefresh: body.forceRefresh,
    allowExternalLlm: true,
  });

  return json({ briefing, aiConfigured: ctx.aiConfigured });
}
