import { z } from 'zod';
import { getCompareDate } from '@/lib/date';
import { reconstructSessionJourney } from '@/lib/journey-engine';
import { buildMasterNavigationGraph } from '@/lib/master-graph-engine';
import { fetchAllModelsStatus } from '@/lib/ml-jobs';
import prisma from '@/lib/prisma';
import type { Auth } from '@/lib/types';
import { canViewWebsite, canViewWebsiteSection } from '@/permissions';
import { getFunnel, getPageviewMetrics, getSessionActivity, getSessionMetrics, getWebsiteSession, getWebsiteStats } from '@/queries/sql';
import { getWebsiteSessionAnomalies } from '@/queries/sql/anomalies/sessionAnomalies';
import { getNavigationGraphEvents } from '@/queries/sql/journeys/getNavigationGraph';
import type { OpenAiToolDefinition } from './client';
import { sanitizeTelemetryData, sanitizeUntrustedText } from './sanitize';

export interface AiToolContext {
  auth: Auth;
  websiteId: string;
  startDate: Date;
  endDate: Date;
  sessionId?: string;
}

export interface AiCitationLink {
  label: string;
  href: string;
  source: string;
}

export interface AiToolExecutionResult {
  tool: string;
  ok: boolean;
  data: Record<string, any>;
  citations: AiCitationLink[];
}

export const ALLOWED_AI_TOOLS = [
  'get_website_summary',
  'get_anomalies',
  'get_behavioral_clusters',
  'get_navigation_predictions',
  'get_ux_friction',
  'get_conversion_insights',
  'get_traffic_forecast',
  'get_session_journey',
  'get_master_graph_summary',
  'get_funnel_stats',
  'get_model_health',
] as const;

export type AllowedAiToolName = (typeof ALLOWED_AI_TOOLS)[number];

export const AI_TOOL_DEFINITIONS: OpenAiToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'get_website_summary',
      description: 'Retrieve overall website KPIs (pageviews, visitors, visits, bounces, previous-period comparison) plus top pages, referrers, and devices.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', minimum: 3, maximum: 20, description: 'Max breakdown rows per category (default 8).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_anomalies',
      description: 'Retrieve Isolation Forest session anomaly summary, rate, pattern breakdown, timeline, and top flagged unusual sessions with baseline observations.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', minimum: 1, maximum: 25, description: 'Max session records to inspect.' },
          classification: { type: 'string', enum: ['all', 'unusual', 'normal'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_behavioral_clusters',
      description: 'Retrieve K-Means + PCA behavioral visitor clusters, sizes, shares, descriptions, silhouette score, and cluster stability ARI.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_navigation_predictions',
      description: 'Retrieve Markov Chain next-page transition probabilities, held-out Top-1/Top-3/MRR accuracy, and unusual navigation deviations.',
      parameters: {
        type: 'object',
        properties: {
          fromPath: { type: 'string', description: 'Optional page path to inspect predicted outgoing transitions.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_ux_friction',
      description: 'Retrieve adaptive UX friction page scores, problematic paths, loop/repeat/error counts, and methodology caveats.',
      parameters: {
        type: 'object',
        properties: {
          limit: { type: 'integer', minimum: 3, maximum: 20 },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_conversion_insights',
      description: 'Retrieve Random Forest conversion prediction metrics (ROC-AUC, Brier, conversion rate), top feature importances, funnel drops, and configured goals.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_traffic_forecast',
      description: 'Retrieve Holt-Winters traffic forecast values, 80%/95% intervals, MAE/RMSE vs naive baselines, fallback status, and anomaly deviations.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_session_journey',
      description: 'Retrieve sanitized step-by-step chronological journey sequence, loops, anomaly observations, cluster assignment, and friction score for a specific sessionId.',
      parameters: {
        type: 'object',
        properties: {
          sessionId: { type: 'string', description: 'Session UUID to inspect (optional if conversation has active sessionContext).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_master_graph_summary',
      description: 'Retrieve aggregated master navigation graph nodes, highest-weight page transitions, and loop metrics.',
      parameters: {
        type: 'object',
        properties: {
          maxNodes: { type: 'integer', minimum: 5, maximum: 20 },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_funnel_stats',
      description: 'Evaluate step-by-step visitor counts and drop-offs for an ordered list of URL paths or custom events.',
      parameters: {
        type: 'object',
        properties: {
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['url', 'event'] },
                value: { type: 'string' },
              },
              required: ['type', 'value'],
            },
            minItems: 2,
            maxItems: 6,
          },
          windowMinutes: { type: 'integer', minimum: 5, maximum: 1440 },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_model_health',
      description: 'Retrieve training status, model versions, sample counts, sufficiency warnings, latency, and evaluation metrics across all 6 ML engines.',
      parameters: { type: 'object', properties: {} },
    },
  },
];

const limitArgSchema = z.object({
  limit: z.coerce.number().int().min(1).max(25).optional().default(10),
});

const anomaliesArgSchema = z.object({
  limit: z.coerce.number().int().min(1).max(25).optional().default(10),
  classification: z.enum(['all', 'unusual', 'normal']).optional().default('all'),
});

const navArgSchema = z.object({
  fromPath: z.string().max(180).optional(),
});

const sessionArgSchema = z.object({
  sessionId: z.string().min(1).max(120).optional(),
});

const masterGraphArgSchema = z.object({
  maxNodes: z.coerce.number().int().min(5).max(20).optional().default(15),
});

const funnelArgSchema = z.object({
  steps: z
    .array(
      z.object({
        type: z.enum(['url', 'event']),
        value: z.string().min(1).max(160),
      }),
    )
    .min(2)
    .max(6)
    .optional(),
  windowMinutes: z.coerce.number().int().min(5).max(1440).optional().default(60),
});

async function assertWebsiteAccess(ctx: AiToolContext) {
  const allowed = await canViewWebsite(ctx.auth, ctx.websiteId);
  if (!allowed) {
    throw new Error('Unauthorized: access denied for requested website.');
  }
  const sectionAllowed = await canViewWebsiteSection(ctx.auth, ctx.websiteId, 'sessions');
  if (!sectionAllowed) {
    throw new Error('Unauthorized: insufficient website section permissions.');
  }
}

export async function executeAiTool(
  toolName: string,
  rawArgs: unknown,
  ctx: AiToolContext,
): Promise<AiToolExecutionResult> {
  await assertWebsiteAccess(ctx);

  let argsObj: Record<string, unknown> = {};
  if (typeof rawArgs === 'string') {
    try {
      argsObj = rawArgs.trim() ? JSON.parse(rawArgs) : {};
    } catch {
      argsObj = {};
    }
  } else if (rawArgs && typeof rawArgs === 'object') {
    argsObj = rawArgs as Record<string, unknown>;
  }

  const baseFilters: any = {
    startDate: ctx.startDate,
    endDate: ctx.endDate,
    unit: 'day',
    timezone: 'UTC',
  };

  if (toolName === 'get_website_summary') {
    const { limit } = limitArgSchema.parse(argsObj);
    const compare = getCompareDate('prev', ctx.startDate, ctx.endDate, new Date());
    const [stats, comparison, topPages, topReferrers, topDevices] = await Promise.all([
      getWebsiteStats(ctx.websiteId, baseFilters),
      getWebsiteStats(ctx.websiteId, { ...baseFilters, startDate: compare.startDate, endDate: compare.endDate }),
      getPageviewMetrics(ctx.websiteId, { type: 'path', limit }, baseFilters),
      getPageviewMetrics(ctx.websiteId, { type: 'referrer', limit: Math.min(limit, 8) }, baseFilters),
      getSessionMetrics(ctx.websiteId, { type: 'device', limit: 5 }, baseFilters),
    ]);

    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        period: { start: ctx.startDate.toISOString(), end: ctx.endDate.toISOString() },
        stats,
        previousPeriodStats: comparison,
        topPages: (topPages || []).slice(0, limit),
        topReferrers: (topReferrers || []).slice(0, 8),
        topDevices: (topDevices || []).slice(0, 5),
      }),
      citations: [
        { label: 'Traffic Overview', href: `/websites/${ctx.websiteId}/traffic`, source: 'Umami Stats API' },
      ],
    };
  }

  if (toolName === 'get_anomalies') {
    const { limit, classification } = anomaliesArgSchema.parse(argsObj);
    const res = await getWebsiteSessionAnomalies(ctx.websiteId, ctx.startDate, ctx.endDate, {
      limit: 100,
      classification,
    });
    const records = res.records.slice(0, limit).map(r => ({
      sessionId: r.sessionId,
      score: r.anomalyScore,
      classification: r.classification,
      observations: r.observations.slice(0, 4),
      patterns: r.details?.anomalousPatterns?.slice(0, 3) || [],
    }));
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        summary: res.summary,
        sessions: records,
      }),
      citations: [
        { label: 'Anomaly Explorer', href: `/websites/${ctx.websiteId}/anomalies`, source: 'Isolation Forest' },
      ],
    };
  }

  if (toolName === 'get_behavioral_clusters') {
    const snap = await prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId: ctx.websiteId,
          modelType: 'clustering',
          scopeKey: 'default',
        },
      },
    });
    if (!snap) {
      return {
        tool: toolName,
        ok: true,
        data: { status: 'insufficient_data', message: 'K-Means clustering has not been trained yet.' },
        citations: [{ label: 'Behavioural Clusters', href: `/websites/${ctx.websiteId}/intelligence/clusters`, source: 'K-Means + PCA' }],
      };
    }
    const payload = (snap.payload as Record<string, any>) || {};
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        modelVersion: snap.modelVersion,
        computedAt: snap.computedAt,
        metrics: snap.metrics,
        profiles: payload.cluster_profiles || [],
        behavioralTrends: payload.behavioral_trends || [],
      }),
      citations: [
        { label: 'Behavioural Clusters', href: `/websites/${ctx.websiteId}/intelligence/clusters`, source: 'K-Means + PCA' },
      ],
    };
  }

  if (toolName === 'get_navigation_predictions') {
    const { fromPath } = navArgSchema.parse(argsObj);
    const snap = await prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId: ctx.websiteId,
          modelType: 'navigation_prediction',
          scopeKey: 'default',
        },
      },
    });
    if (!snap) {
      return {
        tool: toolName,
        ok: true,
        data: { status: 'insufficient_data', message: 'Markov navigation predictor is not trained yet.' },
        citations: [{ label: 'Journey Predictor', href: `/websites/${ctx.websiteId}/intelligence/predictor`, source: 'Markov Chain' }],
      };
    }
    const payload = (snap.payload as Record<string, any>) || {};
    const topNodes: any[] = payload.top_nodes || [];
    const matchedNode = fromPath
      ? topNodes.find(
          n =>
            n.node_id === fromPath ||
            n.node_id === `page:${fromPath}` ||
            n.label === fromPath,
        )
      : null;

    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        modelVersion: snap.modelVersion,
        computedAt: snap.computedAt,
        evaluationMetrics: snap.metrics,
        matchedFromNode: matchedNode,
        topNodes: topNodes.slice(0, 12),
        deviations: (payload.deviations || []).slice(0, 12),
      }),
      citations: [
        { label: 'Journey Predictor', href: `/websites/${ctx.websiteId}/intelligence/predictor`, source: 'Markov Chain' },
      ],
    };
  }

  if (toolName === 'get_ux_friction') {
    const { limit } = limitArgSchema.parse(argsObj);
    const snap = await prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId: ctx.websiteId,
          modelType: 'ux_friction',
          scopeKey: 'default',
        },
      },
    });
    if (!snap) {
      return {
        tool: toolName,
        ok: true,
        data: { status: 'insufficient_data', message: 'UX friction scorer is not calibrated yet.' },
        citations: [{ label: 'UX Friction Analysis', href: `/websites/${ctx.websiteId}/intelligence/friction`, source: 'UX Friction Scorer' }],
      };
    }
    const payload = (snap.payload as Record<string, any>) || {};
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        modelVersion: snap.modelVersion,
        computedAt: snap.computedAt,
        methodologyNote:
          payload.methodology_note ||
          'Scores reflect observed friction indicators (loops, repeats, errors, rapid bursts), not confirmed user frustration.',
        metrics: snap.metrics,
        worstPages: (payload.pages || []).slice(0, limit),
        problematicPaths: (payload.problematic_paths || []).slice(0, 12),
      }),
      citations: [
        { label: 'UX Friction Analysis', href: `/websites/${ctx.websiteId}/intelligence/friction`, source: 'UX Friction Scorer' },
      ],
    };
  }

  if (toolName === 'get_conversion_insights') {
    const [snap, goals] = await Promise.all([
      prisma.client.mlPredictionSnapshot.findUnique({
        where: {
          websiteId_modelType_scopeKey: {
            websiteId: ctx.websiteId,
            modelType: 'conversion_prediction',
            scopeKey: 'default',
          },
        },
      }),
      prisma.client.mlConversionGoal.findMany({
        where: { websiteId: ctx.websiteId, isActive: true },
        take: 10,
      }),
    ]);
    if (!snap) {
      return {
        tool: toolName,
        ok: true,
        data: {
          status: 'insufficient_data',
          goals: goals.map(g => ({ name: g.name, goalType: g.goalType, targetValue: g.targetValue })),
          message: 'Conversion Random Forest model is not trained yet. Configure a goal and train when both converted and non-converted sessions exist.',
        },
        citations: [{ label: 'Conversion Intelligence', href: `/websites/${ctx.websiteId}/intelligence/conversion`, source: 'Random Forest' }],
      };
    }
    const payload = (snap.payload as Record<string, any>) || {};
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        modelVersion: snap.modelVersion,
        computedAt: snap.computedAt,
        goals: goals.map(g => ({ name: g.name, goalType: g.goalType, targetValue: g.targetValue })),
        metrics: snap.metrics,
        featureImportances: (payload.feature_importances || []).slice(0, 10),
        funnelInsights: (payload.funnel_insights || []).slice(0, 8),
      }),
      citations: [
        { label: 'Conversion Intelligence', href: `/websites/${ctx.websiteId}/intelligence/conversion`, source: 'Random Forest' },
      ],
    };
  }

  if (toolName === 'get_traffic_forecast') {
    const snap = await prisma.client.mlPredictionSnapshot.findUnique({
      where: {
        websiteId_modelType_scopeKey: {
          websiteId: ctx.websiteId,
          modelType: 'traffic_forecasting',
          scopeKey: 'default',
        },
      },
    });
    if (!snap) {
      return {
        tool: toolName,
        ok: true,
        data: { status: 'insufficient_data', message: 'Holt-Winters traffic forecast is not trained yet.' },
        citations: [{ label: 'Traffic Forecasting', href: `/websites/${ctx.websiteId}/intelligence/forecasting`, source: 'Holt-Winters' }],
      };
    }
    const payload = (snap.payload as Record<string, any>) || {};
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        modelVersion: snap.modelVersion,
        computedAt: snap.computedAt,
        granularity: payload.granularity,
        method: payload.method,
        isFallback: payload.is_fallback,
        fallbackReason: payload.fallback_reason,
        evaluationMetrics: snap.metrics,
        recentHistorical: (payload.historical || []).slice(-14),
        forecast: (payload.forecast || []).slice(0, 14),
        deviations: (payload.deviations || []).slice(0, 10),
      }),
      citations: [
        { label: 'Traffic Forecasting', href: `/websites/${ctx.websiteId}/intelligence/forecasting`, source: 'Holt-Winters' },
      ],
    };
  }

  if (toolName === 'get_session_journey') {
    const parsed = sessionArgSchema.parse(argsObj);
    const sid = parsed.sessionId || ctx.sessionId;
    if (!sid) {
      return {
        tool: toolName,
        ok: false,
        data: { error: 'Please specify a sessionId to inspect.' },
        citations: [],
      };
    }

    const [sessionRow, activity, anomaly, profile] = await Promise.all([
      getWebsiteSession(ctx.websiteId, sid),
      getSessionActivity(ctx.websiteId, [sid], baseFilters),
      prisma.client.sessionAnomaly.findUnique({
        where: { websiteId_sessionId: { websiteId: ctx.websiteId, sessionId: sid } },
      }),
      prisma.client.mlSessionProfile.findUnique({
        where: { websiteId_sessionId: { websiteId: ctx.websiteId, sessionId: sid } },
      }),
    ]);

    const journey = reconstructSessionJourney((activity || []) as any);
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        sessionId: sid,
        sessionMeta: sessionRow
          ? {
              browser: (sessionRow as any).browser,
              os: (sessionRow as any).os,
              device: (sessionRow as any).device,
              country: (sessionRow as any).country,
              createdAt: (sessionRow as any).createdAt,
            }
          : null,
        stats: journey.stats,
        steps: journey.nodes.slice(0, 40).map(n => ({
          step: n.data.step,
          label: n.data.label,
          eventType: n.data.eventType,
          durationSec: Math.round(n.data.durationMs / 1000),
          isRepeated: n.data.isRepeated,
          isLoop: n.data.isLoop,
        })),
        anomaly: anomaly
          ? {
              score: anomaly.anomalyScore,
              classification: anomaly.classification,
              modelVersion: anomaly.modelVersion,
              observations: anomaly.observations,
            }
          : null,
        mlProfile: profile
          ? {
              clusterId: profile.clusterId,
              clusterLabel: profile.clusterLabel,
              frictionScore: profile.frictionScore,
              conversionProbability: profile.conversionProbability,
            }
          : null,
      }),
      citations: [
        {
          label: `Session ${sanitizeUntrustedText(sid.slice(0, 8), 16)} Journey`,
          href: `/websites/${ctx.websiteId}/user-journey?session=${encodeURIComponent(sid)}`,
          source: 'Journey Engine',
        },
      ],
    };
  }

  if (toolName === 'get_master_graph_summary') {
    const { maxNodes } = masterGraphArgSchema.parse(argsObj);
    const rawEvents = await getNavigationGraphEvents(
      ctx.websiteId,
      { startDate: ctx.startDate, endDate: ctx.endDate, limit: 3500 },
      baseFilters,
    );
    const graph = buildMasterNavigationGraph(rawEvents, { maxNodes, simplifiedMode: true });
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        metrics: graph.summary,
        topNodes: graph.nodes.slice(0, maxNodes).map(n => ({
          id: n.id,
          label: n.data.label,
          visits: n.data.totalVisits,
          exitRate: n.data.observedExitRate,
        })),
        topEdges: graph.edges
          .slice()
          .sort((a, b) => Number(b.data?.transitionCount || 0) - Number(a.data?.transitionCount || 0))
          .slice(0, 15)
          .map(e => ({
            source: e.source,
            target: e.target,
            transitions: e.data?.transitionCount,
            probability: e.data?.percentageOfSourceOutgoing,
          })),
      }),
      citations: [
        { label: 'Master Navigation Graph', href: `/websites/${ctx.websiteId}/master-graph`, source: 'DFG Engine' },
      ],
    };
  }

  if (toolName === 'get_funnel_stats') {
    const parsed = funnelArgSchema.parse(argsObj);
    let steps = parsed.steps;
    if (!steps || steps.length < 2) {
      // Derive top 3 pages or configured goals as sensible default funnel steps
      const topPages = await getPageviewMetrics(ctx.websiteId, { type: 'path', limit: 4 }, baseFilters);
      const paths = (topPages || []).map((p: any) => String(p.x || '/')).filter(Boolean);
      steps =
        paths.length >= 2
          ? paths.slice(0, 4).map(p => ({ type: 'url' as const, value: p }))
          : [
              { type: 'url' as const, value: '/' },
              { type: 'url' as const, value: '/checkout' },
            ];
    }

    const funnel = await getFunnel(
      ctx.websiteId,
      {
        startDate: ctx.startDate,
        endDate: ctx.endDate,
        window: parsed.windowMinutes,
        steps,
      },
      baseFilters,
    );

    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        windowMinutes: parsed.windowMinutes,
        steps: funnel,
      }),
      citations: [
        { label: 'Funnels', href: `/websites/${ctx.websiteId}/funnels`, source: 'Umami Funnel Query' },
      ],
    };
  }

  if (toolName === 'get_model_health') {
    const [status, jobs] = await Promise.all([
      fetchAllModelsStatus(ctx.websiteId),
      prisma.client.mlJob.findMany({
        where: { websiteId: ctx.websiteId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);
    return {
      tool: toolName,
      ok: true,
      data: sanitizeTelemetryData({
        featureSchemaVersion: status.models[0]?.feature_schema_version || '1.0.0',
        models: status.models,
        recentJobs: jobs.map(j => ({
          modelType: j.modelType,
          action: j.action,
          status: j.status,
          completedAt: j.completedAt,
          error: j.error,
        })),
      }),
      citations: [
        { label: 'Model Management', href: `/websites/${ctx.websiteId}/intelligence/models`, source: 'ML Model Registry' },
      ],
    };
  }

  return {
    tool: toolName,
    ok: false,
    data: { error: `Unknown or unpermitted tool: ${sanitizeUntrustedText(toolName, 60)}` },
    citations: [],
  };
}
