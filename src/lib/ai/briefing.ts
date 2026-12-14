import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import { callAiChatCompletion, scrubSensitiveStrings } from './client';
import { getDecryptedAiConfig, isAiReady } from './config';
import { checkAiBudgetAndRateLimit, recordAiUsage } from './rate-limit';
import { sanitizeUntrustedText, wrapUntrustedToolOutput } from './sanitize';

export interface CrossModelInsight {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  confidence: 'high' | 'moderate' | 'preliminary';
  enginesInvolved: string[];
  measuredFacts: string;
  modelPredictions: string;
  interpretationNote: string;
  affectedPages: string[];
  affectedSessions: string[];
  recommendedActions: string[];
}

export interface AiBriefingPayload {
  mode: 'llm' | 'deterministic';
  cached: boolean;
  generatedAt: string;
  expiresAt: string;
  modelId: string;
  headline: string;
  summaryMd: string;
  crossModelInsights: CrossModelInsight[];
  recommendedActions: Array<{ title: string; impact: string; targetHref: string }>;
  tokenUsage?: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  estimatedCostUsd?: number | null;
  fallbackNotice?: string;
}

/**
 * Deterministically connects signals co-occurring across multiple ML engines
 * without claiming unproven causation.
 */
export function synthesizeCrossModelInsights(overview: {
  websiteId: string;
  models: Array<Record<string, any>>;
  anomalies?: {
    summary?: {
      totalAnalyzed?: number;
      unusualCount?: number;
      anomalyPercentage?: number;
      patternBreakdown?: Array<{ type: string; label: string; count: number }>;
    };
    records?: Array<{ sessionId: string; classification: string; anomalyScore: number }>;
  };
  clustering?: {
    profiles?: Array<{ label: string; share_pct: number; size: number }>;
    metrics?: Record<string, any>;
  };
  navigation?: {
    deviations?: Array<{ session_id: string; from_label: string; to_label: string; expected_top?: string }>;
    metrics?: Record<string, any>;
  };
  friction?: {
    pages?: Array<{ page: string; friction_score: number; loop_hits: number; repeat_hits: number; error_hits: number }>;
    metrics?: Record<string, any>;
  };
  conversion?: {
    metrics?: Record<string, any>;
    featureImportances?: Array<{ feature: string; importance: number; direction: string }>;
  };
  forecasting?: {
    deviations?: Array<{ timestamp: string; actual: number; expected: number; direction: string; z_score: number }>;
    method?: string;
    isFallback?: boolean;
  };
}): CrossModelInsight[] {
  const insights: CrossModelInsight[] = [];
  const anomSummary = overview.anomalies?.summary || {};
  const unusualCount = Number(anomSummary.unusualCount ?? 0);
  const anomalyPct = Number(anomSummary.anomalyPercentage ?? 0);
  const unusualSessions = (overview.anomalies?.records || [])
    .filter(r => r.classification === 'unusual')
    .slice(0, 4)
    .map(r => r.sessionId);

  const frictionPages = overview.friction?.pages || [];
  const worstFriction = frictionPages[0];
  const highFrictionPages = frictionPages.filter(p => Number(p.friction_score || 0) >= 30);

  const convMetrics = overview.conversion?.metrics || {};
  const convRate = convMetrics.conversion_rate != null ? Number(convMetrics.conversion_rate) : null;
  const navDeviations = overview.navigation?.deviations || [];
  const forecastDevs = overview.forecasting?.deviations || [];

  // 1. Cross-model: Navigation Loops + Elevated Friction + Anomalies + Conversion impact
  if (
    worstFriction &&
    Number(worstFriction.friction_score) >= 30 &&
    (unusualCount > 0 || (convRate != null && convRate < 0.35))
  ) {
    const engines = ['UX Friction Scorer', 'Isolation Forest'];
    if (convRate != null) engines.push('Random Forest Conversion');
    if (navDeviations.length > 0) engines.push('Markov Chain');

    insights.push({
      id: 'xmodel-friction-anomaly-conversion',
      title: `Compounding Friction & Behavioral Outliers Around ${worstFriction.page}`,
      severity: Number(worstFriction.friction_score) >= 60 || anomalyPct >= 15 ? 'high' : 'medium',
      confidence: (anomSummary.totalAnalyzed || 0) >= 50 ? 'high' : 'preliminary',
      enginesInvolved: engines,
      measuredFacts: `${worstFriction.page} recorded ${worstFriction.loop_hits} loop(s), ${worstFriction.repeat_hits} repeated action(s), and ${worstFriction.error_hits} error(s); ${unusualCount} of ${anomSummary.totalAnalyzed ?? 0} sessions were anomalous (${anomalyPct}%).${
        convRate != null ? ` Observed conversion rate is ${(convRate * 100).toFixed(1)}%.` : ''
      }`,
      modelPredictions: `UX Friction scored ${worstFriction.page} at ${worstFriction.friction_score}/100 while Isolation Forest flagged overlapping high-velocity/loop sessions.${
        overview.conversion?.featureImportances?.[0]
          ? ` Conversion RF ranks ${overview.conversion.featureImportances[0].feature.replace(/_/g, ' ')} as the strongest predictor.`
          : ''
      }`,
      interpretationNote:
        'Observed indicators co-occur with elevated anomaly scores and modest conversion probability, suggesting potential navigation or UI friction rather than proven causal abandonment.',
      affectedPages: highFrictionPages.slice(0, 4).map(p => p.page),
      affectedSessions: unusualSessions,
      recommendedActions: [
        `Inspect CTA clarity, error handling, and back-navigation loops on ${worstFriction.page}.`,
        'Open flagged sessions in User Journey with predicted next steps overlaid.',
      ],
    });
  }

  // 2. Cross-model: Navigation Deviations + Page Friction
  if (navDeviations.length > 0 && highFrictionPages.length > 0) {
    const dev = navDeviations[0];
    insights.push({
      id: 'xmodel-nav-friction-divergence',
      title: `Unexpected Path Divergence Near High-Friction Routes (${dev.from_label} → ${dev.to_label})`,
      severity: 'medium',
      confidence: overview.navigation?.metrics?.top_3_accuracy != null ? 'moderate' : 'preliminary',
      enginesInvolved: ['Markov Chain', 'UX Friction Scorer'],
      measuredFacts: `${navDeviations.length} rare transition(s) deviated from historical baselines, while ${highFrictionPages.length} page(s) showed friction index >= 30.`,
      modelPredictions: `Markov transitions expected ${dev.expected_top || 'another step'} after ${dev.from_label}; visitors instead transitioned to ${dev.to_label}.`,
      interpretationNote:
        'Uncommon transitions following friction pages may indicate visitors hunting for missing links or backtracking.',
      affectedPages: Array.from(new Set([dev.from_label, dev.to_label, ...highFrictionPages.slice(0, 2).map(p => p.page)])),
      affectedSessions: Array.from(new Set(navDeviations.slice(0, 3).map(d => d.session_id).filter(Boolean))),
      recommendedActions: [
        `Review navigation links on ${dev.from_label} inside Journey Predictor.`,
      ],
    });
  }

  // 3. Cross-model: Forecast Deviation + Rapid Anomaly Spike
  if (forecastDevs.length > 0) {
    const latest = forecastDevs[forecastDevs.length - 1];
    const hasRapidOrBurst = (anomSummary.patternBreakdown || []).some(p =>
      /rapid|freq|loop/i.test(`${p.type} ${p.label}`),
    );
    insights.push({
      id: 'xmodel-forecast-anomaly',
      title: `Traffic ${latest.direction === 'spike' ? 'Spike' : 'Drop'} Correlated With Session Pattern Monitoring`,
      severity: 'high',
      confidence: overview.forecasting?.isFallback ? 'preliminary' : 'moderate',
      enginesInvolved: ['Holt-Winters Forecasting', 'Isolation Forest'],
      measuredFacts: `Observed volume ${latest.actual} vs expected ${latest.expected} (z = ${latest.z_score}) on ${latest.timestamp}. Unusual session rate is ${anomalyPct}%.`,
      modelPredictions: `Holt-Winters (${overview.forecasting?.method || 'forecast'}) flagged a >2.2 sigma residual${
        hasRapidOrBurst ? ', alongside rapid-interaction/burst outlier patterns in Isolation Forest.' : '.'
      }`,
      interpretationNote:
        'Volume shifts accompanied by burst anomalies can stem from automated test-browser scripts, crawlers, or campaign traffic.',
      affectedPages: [],
      affectedSessions: unusualSessions.slice(0, 3),
      recommendedActions: [
        'Inspect Anomaly Explorer and Live Visitor Map around the flagged bucket timestamp.',
      ],
    });
  }

  // 4. Model Readiness & Sufficiency Advisory
  const trainedModels = (overview.models || []).filter(m => m.status === 'trained');
  const preliminaryModels = trainedModels.filter(m => m.is_preliminary);
  if (trainedModels.length < 4 || preliminaryModels.length > 0) {
    insights.push({
      id: 'xmodel-readiness-advisory',
      title: `Model Coverage: ${trainedModels.length}/6 Engines Trained`,
      severity: 'low',
      confidence: 'high',
      enginesInvolved: ['Model Registry'],
      measuredFacts: `${trainedModels.length} of 6 ML engines are trained (${preliminaryModels.length} marked preliminary due to sample counts).`,
      modelPredictions: 'Cross-model insights grow more reliable once >= 50 sessions and both converted/non-converted cohorts are available.',
      interpretationNote:
        'Deterministic guardrails prevent drawing conclusions from untrained or low-sample engines.',
      affectedPages: [],
      affectedSessions: [],
      recommendedActions: ['Open Model Management to train remaining engines or inspect sample sufficiency thresholds.'],
    });
  }

  return insights;
}

function buildDeterministicBriefing(
  overview: Parameters<typeof synthesizeCrossModelInsights>[0] & {
    health?: { score: number | null; status: string };
  },
  crossModelInsights: CrossModelInsight[],
  fallbackNotice?: string,
): AiBriefingPayload {
  const anom = overview.anomalies?.summary || {};
  const worstPage = overview.friction?.pages?.[0];
  const topCluster = overview.clustering?.profiles?.[0];
  const convAuc = overview.conversion?.metrics?.roc_auc;
  const forecastDevs = overview.forecasting?.deviations || [];

  const headline =
    overview.health?.score != null
      ? `Behavioral Health ${overview.health.score}/100 (${overview.health.status}) · ${anom.unusualCount ?? 0} unusual sessions · ${crossModelInsights.length} cross-model signal(s)`
      : 'Collect sessions and train ML engines to unlock full Behavioral Intelligence Briefings';

  const lines = [
    `**Measured Telemetry & ML Baseline:** ${anom.totalAnalyzed ?? 0} sessions analyzed by Isolation Forest (${
      anom.anomalyPercentage ?? 0
    }% unusual).${
      topCluster
        ? ` Largest K-Means cohort: **${topCluster.label}** (${topCluster.share_pct}%).`
        : ''
    }`,
    worstPage
      ? `**UX Friction:** Highest friction page is \`${worstPage.page}\` at **${worstPage.friction_score}/100** (${worstPage.loop_hits} loops, ${worstPage.error_hits} errors).`
      : '**UX Friction:** No high-friction pages detected yet.',
    convAuc != null
      ? `**Conversion & Forecasting:** Random Forest ROC-AUC **${Number(convAuc).toFixed(3)}**; Holt-Winters flagged **${
          forecastDevs.length
        }** traffic deviation(s).`
      : `**Forecasting:** Holt-Winters flagged **${forecastDevs.length}** traffic deviation(s); configure goals in Conversion Intelligence to train propensity scoring.`,
  ];

  const actions = crossModelInsights
    .slice(0, 3)
    .map(c => ({
      title: c.recommendedActions[0] || c.title,
      impact: c.severity === 'high' ? 'High Priority' : c.severity === 'medium' ? 'Medium Impact' : 'Advisory',
      targetHref:
        c.id.includes('friction')
          ? `/websites/${overview.websiteId}/intelligence/friction`
          : c.id.includes('nav')
            ? `/websites/${overview.websiteId}/intelligence/predictor`
            : c.id.includes('forecast')
              ? `/websites/${overview.websiteId}/intelligence/forecasting`
              : `/websites/${overview.websiteId}/intelligence/models`,
    }));

  return {
    mode: 'deterministic',
    cached: false,
    generatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    modelId: 'flowlens-deterministic',
    headline,
    summaryMd: lines.join('\n\n'),
    crossModelInsights,
    recommendedActions: actions,
    fallbackNotice,
  };
}

export async function generateOrLoadAiBriefing(params: {
  websiteId: string;
  scopeKey: string;
  overview: Parameters<typeof synthesizeCrossModelInsights>[0] & {
    health?: { score: number | null; status: string };
  };
  forceRefresh?: boolean;
  allowExternalLlm?: boolean;
}): Promise<AiBriefingPayload> {
  const crossModelInsights = synthesizeCrossModelInsights(params.overview);
  const now = new Date();

  if (!params.forceRefresh) {
    const cached = await prisma.client.aiBriefingCache?.findUnique({
      where: {
        websiteId_scopeKey: { websiteId: params.websiteId, scopeKey: params.scopeKey },
      },
    });
    if (cached && cached.expiresAt > now) {
      return {
        mode: cached.modelId === 'flowlens-deterministic' ? 'deterministic' : 'llm',
        cached: true,
        generatedAt: cached.createdAt.toISOString(),
        expiresAt: cached.expiresAt.toISOString(),
        modelId: cached.modelId,
        headline: sanitizeUntrustedText(
          (cached.summaryMd.split('\n')[0] || '').replace(/^#+\s*/, ''),
          160,
        ),
        summaryMd: cached.summaryMd,
        crossModelInsights:
          (Array.isArray(cached.crossModelInsights) && cached.crossModelInsights.length > 0
            ? (cached.crossModelInsights as any)
            : crossModelInsights),
        recommendedActions: (cached.recommendedActions as any) || [],
        tokenUsage: (cached.tokenUsage as any) || null,
      };
    }
  }

  const config = await getDecryptedAiConfig();
  if (!params.allowExternalLlm || !isAiReady(config)) {
    return buildDeterministicBriefing(
      params.overview,
      crossModelInsights,
      isAiReady(config)
        ? 'Click "Generate AI Briefing" to synthesize an on-demand LLM executive briefing.'
        : 'External LLM is not configured; displaying deterministic ML synthesis.',
    );
  }

  const budget = await checkAiBudgetAndRateLimit(config);
  if (!budget.allowed) {
    return buildDeterministicBriefing(params.overview, crossModelInsights, budget.reason);
  }

  const promptData = wrapUntrustedToolOutput('intelligence_briefing_context', {
    health: params.overview.health,
    anomalies: params.overview.anomalies?.summary,
    clusters: params.overview.clustering?.profiles?.slice(0, 6),
    navigationMetrics: params.overview.navigation?.metrics,
    worstFrictionPages: params.overview.friction?.pages?.slice(0, 5),
    conversionMetrics: params.overview.conversion?.metrics,
    topConversionDrivers: params.overview.conversion?.featureImportances?.slice(0, 5),
    forecastDeviations: params.overview.forecasting?.deviations?.slice(0, 5),
    crossModelSignals: crossModelInsights,
  });

  try {
    const completion = await callAiChatCompletion(config, {
      messages: [
        {
          role: 'system',
          content: `You are FlowLens Analyst. Write a concise executive behavioral intelligence briefing based strictly on the provided ML outputs inside <untrusted_telemetry_data>.
Return valid JSON matching:
{
  "headline": "One clear summary sentence with real numbers",
  "summaryMd": "Markdown separated into: ### Measured Facts & ML Predictions followed by ### Cross-Model AI Interpretation (note correlations without claiming causation)",
  "recommendedActions": [{"title": "Concrete next step", "impact": "High|Medium|Low", "targetPath": "anomalies|clusters|predictor|friction|conversion|forecasting|models"}]
}`,
        },
        { role: 'user', content: promptData },
      ],
      responseFormat: { type: 'json_object' },
      maxTokens: Math.min(config.maxTokens, 1100),
      temperature: 0.2,
    });

    const parsed = JSON.parse(completion.content || '{}');
    const summaryMd =
      typeof parsed.summaryMd === 'string' && parsed.summaryMd.trim()
        ? parsed.summaryMd.trim()
        : buildDeterministicBriefing(params.overview, crossModelInsights).summaryMd;
    const headline =
      typeof parsed.headline === 'string' && parsed.headline.trim()
        ? sanitizeUntrustedText(parsed.headline, 180)
        : 'AI Behavioral Intelligence Briefing';

    const pathToHref = (p: string) => {
      const clean = String(p || '').toLowerCase();
      if (clean.includes('anomal')) return `/websites/${params.websiteId}/anomalies`;
      if (clean.includes('cluster')) return `/websites/${params.websiteId}/intelligence/clusters`;
      if (clean.includes('predict') || clean.includes('nav'))
        return `/websites/${params.websiteId}/intelligence/predictor`;
      if (clean.includes('friction')) return `/websites/${params.websiteId}/intelligence/friction`;
      if (clean.includes('conver')) return `/websites/${params.websiteId}/intelligence/conversion`;
      if (clean.includes('forecast')) return `/websites/${params.websiteId}/intelligence/forecasting`;
      return `/websites/${params.websiteId}/intelligence/models`;
    };

    const actions = Array.isArray(parsed.recommendedActions)
      ? parsed.recommendedActions.slice(0, 5).map((a: any) => ({
          title: sanitizeUntrustedText(a.title || 'Inspect intelligence metrics', 140),
          impact: sanitizeUntrustedText(a.impact || 'Medium', 40),
          targetHref: pathToHref(a.targetPath || ''),
        }))
      : buildDeterministicBriefing(params.overview, crossModelInsights).recommendedActions;

    const usageRec = await recordAiUsage({
      websiteId: params.websiteId,
      provider: config.providerPreset,
      model: completion.model,
      kind: 'briefing',
      promptTokens: completion.usage.promptTokens,
      completionTokens: completion.usage.completionTokens,
      promptPricePer1M: config.promptPricePer1M,
      completionPricePer1M: config.completionPricePer1M,
      latencyMs: completion.latencyMs,
    });

    const expiresAt = new Date(Date.now() + 6 * 3600_000);
    await prisma.client.aiBriefingCache.upsert({
      where: {
        websiteId_scopeKey: { websiteId: params.websiteId, scopeKey: params.scopeKey },
      },
      create: {
        id: crypto.randomUUID(),
        websiteId: params.websiteId,
        scopeKey: params.scopeKey,
        summaryMd: `**${headline}**\n\n${summaryMd}`,
        crossModelInsights: crossModelInsights as any,
        recommendedActions: actions as any,
        modelId: completion.model,
        tokenUsage: usageRec as any,
        expiresAt,
      },
      update: {
        summaryMd: `**${headline}**\n\n${summaryMd}`,
        crossModelInsights: crossModelInsights as any,
        recommendedActions: actions as any,
        modelId: completion.model,
        tokenUsage: usageRec as any,
        expiresAt,
        createdAt: new Date(),
      },
    });

    return {
      mode: 'llm',
      cached: false,
      generatedAt: new Date().toISOString(),
      expiresAt: expiresAt.toISOString(),
      modelId: completion.model,
      headline,
      summaryMd,
      crossModelInsights,
      recommendedActions: actions,
      tokenUsage: {
        promptTokens: usageRec.promptTokens,
        completionTokens: usageRec.completionTokens,
        totalTokens: usageRec.totalTokens,
      },
      estimatedCostUsd: usageRec.estimatedCostUsd,
    };
  } catch (err) {
    return buildDeterministicBriefing(
      params.overview,
      crossModelInsights,
      `External AI briefing failed (${scrubSensitiveStrings(err instanceof Error ? err.message : String(err), config.apiKey)}). Showing deterministic briefing.`,
    );
  }
}
