import crypto from 'node:crypto';
import { generateOrLoadAiBriefing } from '@/lib/ai/briefing';
import { getDecryptedAiConfig, isAiReady } from '@/lib/ai/config';
import {
  computeBehavioralHealth,
  generateExplainableFindings,
} from '@/lib/intelligence-insights';
import { fetchAllModelsStatus } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { analyticsSchema } from '@/lib/analytics-schema';
import { getWebsiteSessionAnomalies } from '@/queries/sql/anomalies/sessionAnomalies';

const overviewQuerySchema = analyticsSchema({});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, overviewQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);

  const [anomaliesData, modelsStatus, snapshots] = await Promise.all([
    getWebsiteSessionAnomalies(websiteId, filters.startDate, filters.endDate, {
      limit: 200,
    }),
    fetchAllModelsStatus(websiteId),
    prisma.client.mlPredictionSnapshot.findMany({
      where: { websiteId, scopeKey: 'default' },
    }),
  ]);

  const byType = new Map(snapshots.map(s => [s.modelType, s]));
  const clusterSnap = byType.get('clustering');
  const navSnap = byType.get('navigation_prediction');
  const frictionSnap = byType.get('ux_friction');
  const convSnap = byType.get('conversion_prediction');
  const forecastSnap = byType.get('traffic_forecasting');

  const clusterPayload = (clusterSnap?.payload as Record<string, any>) || {};
  const clusterMetrics = (clusterSnap?.metrics as Record<string, any>) || {};
  const navPayload = (navSnap?.payload as Record<string, any>) || {};
  const navMetrics = (navSnap?.metrics as Record<string, any>) || {};
  const frictionPayload = (frictionSnap?.payload as Record<string, any>) || {};
  const frictionMetrics = (frictionSnap?.metrics as Record<string, any>) || {};
  const convPayload = (convSnap?.payload as Record<string, any>) || {};
  const convMetrics = (convSnap?.metrics as Record<string, any>) || {};
  const forecastPayload = (forecastSnap?.payload as Record<string, any>) || {};
  const forecastMetrics = (forecastSnap?.metrics as Record<string, any>) || {};

  const health = computeBehavioralHealth({
    anomalyRatePct: anomaliesData.summary.anomalyPercentage,
    totalAnalyzed: anomaliesData.summary.totalAnalyzed,
    meanFrictionScore:
      frictionMetrics.mean_friction_score != null
        ? Number(frictionMetrics.mean_friction_score)
        : null,
    top3Accuracy:
      navMetrics.top_3_accuracy != null ? Number(navMetrics.top_3_accuracy) : null,
    forecastDeviationCount: Array.isArray(forecastPayload.deviations)
      ? forecastPayload.deviations.length
      : null,
    hasForecast: Boolean(forecastSnap),
  });

  const anomModelMeta = modelsStatus.models.find(m => m.model_type === 'anomaly_detection');
  const findings = generateExplainableFindings({
    anomalies: {
      ...anomaliesData.summary,
      records: anomaliesData.records,
      modelVersion: anomModelMeta?.model_version,
    },
    clustering: clusterSnap
      ? {
          modelVersion: clusterSnap.modelVersion,
          profiles: clusterPayload.cluster_profiles || [],
          silhouetteScore: clusterMetrics.silhouette_score ?? null,
        }
      : undefined,
    navigation: navSnap
      ? {
          modelVersion: navSnap.modelVersion,
          top3Accuracy: navMetrics.top_3_accuracy ?? null,
          deviations: navPayload.deviations || [],
        }
      : undefined,
    friction: frictionSnap
      ? {
          modelVersion: frictionSnap.modelVersion,
          pages: frictionPayload.pages || [],
          highFrictionSessions: frictionMetrics.high_friction_sessions ?? 0,
        }
      : undefined,
    conversion: convSnap
      ? {
          modelVersion: convSnap.modelVersion,
          rocAuc: convMetrics.roc_auc ?? null,
          conversionRate: convMetrics.conversion_rate ?? null,
          topDriver: convPayload.funnel_insights?.[0] || null,
        }
      : undefined,
    forecasting: forecastSnap
      ? {
          modelVersion: forecastSnap.modelVersion,
          method: forecastPayload.method,
          isFallback: forecastPayload.is_fallback,
          deviations: forecastPayload.deviations || [],
        }
      : undefined,
  });

  const scopeKey = crypto
    .createHash('sha1')
    .update(
      `${filters.startDate.toISOString().slice(0, 10)}_${filters.endDate.toISOString().slice(0, 10)}_${modelsStatus.models
        .map(m => `${m.model_type}:${m.model_version || '0'}`)
        .join('|')}`,
    )
    .digest('hex')
    .slice(0, 16);

  const [aiCfg, aiBriefing] = await Promise.all([
    getDecryptedAiConfig(),
    generateOrLoadAiBriefing({
      websiteId,
      scopeKey,
      overview: {
        websiteId,
        health,
        models: modelsStatus.models,
        anomalies: { summary: anomaliesData.summary, records: anomaliesData.records },
        clustering: { profiles: clusterPayload.cluster_profiles || [], metrics: clusterMetrics },
        navigation: { deviations: navPayload.deviations || [], metrics: navMetrics },
        friction: { pages: frictionPayload.pages || [], metrics: frictionMetrics },
        conversion: {
          metrics: convMetrics,
          featureImportances: convPayload.feature_importances || [],
        },
        forecasting: {
          deviations: forecastPayload.deviations || [],
          method: forecastPayload.method,
          isFallback: Boolean(forecastPayload.is_fallback),
        },
      },
      forceRefresh: false,
      allowExternalLlm: false,
    }),
  ]);

  return json({
    aiConfigured: isAiReady(aiCfg),
    aiBriefing,
    crossModelInsights: aiBriefing.crossModelInsights,
    health,
    findings,
    models: modelsStatus.models,
    jobs: modelsStatus.jobs,
    anomalies: {
      summary: anomaliesData.summary,
      recentUnusual: anomaliesData.records
        .filter(r => r.classification === 'unusual')
        .slice(0, 8),
    },
    clustering: {
      profiles: clusterPayload.cluster_profiles || [],
      points: (clusterPayload.points || []).slice(0, 200),
      explainedVariance: clusterPayload.pca_explained_variance || [],
      metrics: clusterMetrics,
    },
    navigation: {
      topNodes: (navPayload.top_nodes || []).slice(0, 12),
      transitionProbs: navPayload.transition_probs || {},
      deviations: (navPayload.deviations || []).slice(0, 10),
      metrics: navMetrics,
    },
    friction: {
      pages: (frictionPayload.pages || []).slice(0, 10),
      metrics: frictionMetrics,
      methodologyNote: frictionPayload.methodology_note || null,
    },
    conversion: {
      featureImportances: (convPayload.feature_importances || []).slice(0, 8),
      funnelInsights: convPayload.funnel_insights || [],
      sessionPredictions: (convPayload.session_predictions || []).slice(0, 10),
      metrics: convMetrics,
    },
    forecasting: {
      granularity: forecastPayload.granularity || null,
      method: forecastPayload.method || null,
      isFallback: Boolean(forecastPayload.is_fallback),
      fallbackReason: forecastPayload.fallback_reason || null,
      historical: forecastPayload.historical || [],
      forecast: forecastPayload.forecast || [],
      deviations: forecastPayload.deviations || [],
      metrics: forecastMetrics,
    },
  });
}
