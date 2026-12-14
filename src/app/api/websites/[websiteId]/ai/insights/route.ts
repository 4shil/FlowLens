import crypto from 'node:crypto';
import { z } from 'zod';
import { synthesizeCrossModelInsights } from '@/lib/ai/briefing';
import { analyticsSchema } from '@/lib/analytics-schema';
import { generateExplainableFindings } from '@/lib/intelligence-insights';
import { fetchAllModelsStatus } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteSessionAnomalies } from '@/queries/sql/anomalies/sessionAnomalies';

export interface InsightCentreItem {
  findingKey: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  confidence: 'high' | 'moderate' | 'preliminary';
  confidenceDefinition: string;
  measuredFacts: string;
  modelPredictions: string;
  interpretation: string;
  relatedEngines: string[];
  affectedPages: string[];
  affectedSessions: string[];
  recommendedActions: string[];
  period: { start: string; end: string };
  analyticsLink: string;
  status: 'active' | 'dismissed' | 'bookmarked';
  note?: string | null;
}

const CONFIDENCE_DEFS: Record<'high' | 'moderate' | 'preliminary', string> = {
  high: 'Backed by trained models with >=50 samples and consistent multi-metric signals.',
  moderate: 'Derived from trained models with adequate samples but seasonal or subset variance.',
  preliminary: 'Based on low sample counts or fallback heuristics; collect more traffic before major changes.',
};

const getQuerySchema = analyticsSchema({});
const stateMutationSchema = z.object({
  findingKey: z.string().min(1).max(120),
  action: z.enum(['bookmark', 'dismiss', 'restore']),
  note: z.string().max(400).optional(),
});

function routeForCategory(websiteId: string, category: string): string {
  if (category === 'anomaly') return `/websites/${websiteId}/anomalies`;
  if (category === 'clustering') return `/websites/${websiteId}/intelligence/clusters`;
  if (category === 'navigation') return `/websites/${websiteId}/intelligence/predictor`;
  if (category === 'friction') return `/websites/${websiteId}/intelligence/friction`;
  if (category === 'conversion') return `/websites/${websiteId}/intelligence/conversion`;
  if (category === 'forecasting') return `/websites/${websiteId}/intelligence/forecasting`;
  return `/websites/${websiteId}/intelligence/models`;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, getQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);

  const [anomaliesData, modelsStatus, snapshots, savedStates] = await Promise.all([
    getWebsiteSessionAnomalies(websiteId, filters.startDate, filters.endDate, { limit: 200 }),
    fetchAllModelsStatus(websiteId),
    prisma.client.mlPredictionSnapshot.findMany({ where: { websiteId, scopeKey: 'default' } }),
    prisma.client.aiInsightState?.findMany({ where: { websiteId } }) ?? [],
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

  const anomModel = modelsStatus.models.find(m => m.model_type === 'anomaly_detection');
  const singleModelFindings = generateExplainableFindings({
    anomalies: {
      ...anomaliesData.summary,
      records: anomaliesData.records,
      modelVersion: anomModel?.model_version,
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

  const crossModel = synthesizeCrossModelInsights({
    websiteId,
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
  });

  const stateByKey = new Map<string, any>(
    (Array.isArray(savedStates) ? savedStates : []).map((s: any) => [s.findingKey, s]),
  );
  const period = {
    start: filters.startDate.toISOString(),
    end: filters.endDate.toISOString(),
  };

  // Deduplicate by canonical findingKey
  const dedupedMap = new Map<string, InsightCentreItem>();

  for (const cm of crossModel) {
    const saved = stateByKey.get(cm.id);
    dedupedMap.set(cm.id, {
      findingKey: cm.id,
      title: cm.title,
      severity: cm.severity,
      confidence: cm.confidence,
      confidenceDefinition: CONFIDENCE_DEFS[cm.confidence],
      measuredFacts: cm.measuredFacts,
      modelPredictions: cm.modelPredictions,
      interpretation: cm.interpretationNote,
      relatedEngines: cm.enginesInvolved,
      affectedPages: cm.affectedPages,
      affectedSessions: cm.affectedSessions,
      recommendedActions: cm.recommendedActions,
      period,
      analyticsLink: routeForCategory(
        websiteId,
        cm.id.includes('friction')
          ? 'friction'
          : cm.id.includes('nav')
            ? 'navigation'
            : cm.id.includes('forecast')
              ? 'forecasting'
              : 'models',
      ),
      status: (saved?.status as any) || 'active',
      note: saved?.note || null,
    });
  }

  for (const f of singleModelFindings) {
    if (dedupedMap.has(f.id)) continue;
    const saved = stateByKey.get(f.id);
    const matchingModel = modelsStatus.models.find(m =>
      f.modelOrMethod.toLowerCase().includes(String(m.display_name || '').split(' ')[0].toLowerCase()),
    );
    const conf: 'high' | 'moderate' | 'preliminary' = matchingModel?.is_preliminary
      ? 'preliminary'
      : f.priority === 'high'
        ? 'high'
        : 'moderate';

    dedupedMap.set(f.id, {
      findingKey: f.id,
      title: f.title,
      severity: f.priority,
      confidence: conf,
      confidenceDefinition: CONFIDENCE_DEFS[conf],
      measuredFacts: f.supportingEvidence,
      modelPredictions: `${f.modelOrMethod}: ${f.scoreOrProbability}`,
      interpretation: `${f.description} (${f.limitations})`,
      relatedEngines: [f.modelOrMethod],
      affectedPages: f.relatedPages,
      affectedSessions: f.relatedSessions,
      recommendedActions: f.suggestions,
      period,
      analyticsLink: routeForCategory(websiteId, f.category),
      status: (saved?.status as any) || 'active',
      note: saved?.note || null,
    });
  }

  const insights = Array.from(dedupedMap.values());
  const sevRank = { high: 0, medium: 1, low: 2 };
  insights.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);

  return json({
    insights,
    confidenceDefinitions: CONFIDENCE_DEFS,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, stateMutationSchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const nextStatus =
    body.action === 'bookmark' ? 'bookmarked' : body.action === 'dismiss' ? 'dismissed' : 'active';

  const updated = await prisma.client.aiInsightState.upsert({
    where: {
      websiteId_findingKey: { websiteId, findingKey: body.findingKey },
    },
    create: {
      id: crypto.randomUUID(),
      websiteId,
      findingKey: body.findingKey,
      status: nextStatus,
      note: body.note ?? null,
    },
    update: {
      status: nextStatus,
      ...(body.note !== undefined ? { note: body.note } : {}),
    },
  });

  return json({ state: updated });
}
