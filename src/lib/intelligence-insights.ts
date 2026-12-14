export interface ExplainableFinding {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  category:
    | 'anomaly'
    | 'clustering'
    | 'navigation'
    | 'friction'
    | 'conversion'
    | 'forecasting';
  description: string;
  supportingEvidence: string;
  relatedSessions: string[];
  relatedPages: string[];
  modelOrMethod: string;
  scoreOrProbability: string;
  limitations: string;
  suggestions: string[];
}

export interface BehavioralHealthBreakdown {
  score: number | null;
  status: 'healthy' | 'attention' | 'critical' | 'insufficient_data';
  formula: string;
  components: Array<{
    key: string;
    label: string;
    value: number | null;
    weight: number;
    detail: string;
  }>;
}

export function computeBehavioralHealth(input: {
  anomalyRatePct: number | null;
  totalAnalyzed: number;
  meanFrictionScore: number | null;
  top3Accuracy: number | null;
  forecastDeviationCount: number | null;
  hasForecast: boolean;
}): BehavioralHealthBreakdown {
  const weighted: Array<{
    key: string;
    label: string;
    value: number | null;
    weight: number;
    detail: string;
  }> = [];

  const normalityVal =
    input.totalAnalyzed > 0 && input.anomalyRatePct != null
      ? Math.max(0, Math.min(100, 100 - input.anomalyRatePct * 2.5))
      : null;
  weighted.push({
    key: 'normality',
    label: 'Session Normality',
    value: normalityVal != null ? Math.round(normalityVal * 10) / 10 : null,
    weight: 0.35,
    detail:
      input.totalAnalyzed > 0 && input.anomalyRatePct != null
        ? `100 - (${input.anomalyRatePct}% anomaly rate × 2.5)`
        : 'Requires trained Isolation Forest + analyzed sessions',
  });

  const smoothUxVal =
    input.meanFrictionScore != null
      ? Math.max(0, Math.min(100, 100 - input.meanFrictionScore))
      : null;
  weighted.push({
    key: 'ux_smoothness',
    label: 'UX Smoothness',
    value: smoothUxVal != null ? Math.round(smoothUxVal * 10) / 10 : null,
    weight: 0.35,
    detail:
      input.meanFrictionScore != null
        ? `100 - ${input.meanFrictionScore} mean friction score`
        : 'Requires calibrated UX Friction baseline',
  });

  const navVal =
    input.top3Accuracy != null ? Math.round(input.top3Accuracy * 1000) / 10 : null;
  weighted.push({
    key: 'predictability',
    label: 'Navigation Predictability',
    value: navVal,
    weight: 0.15,
    detail:
      input.top3Accuracy != null
        ? `Markov held-out Top-3 accuracy (${navVal}%)`
        : 'Requires trained Markov navigation predictor',
  });

  const stabilityVal = input.hasForecast
    ? Math.max(0, 100 - (input.forecastDeviationCount || 0) * 12)
    : null;
  weighted.push({
    key: 'traffic_stability',
    label: 'Traffic Stability',
    value: stabilityVal,
    weight: 0.15,
    detail: input.hasForecast
      ? `100 - (${input.forecastDeviationCount || 0} flagged deviations × 12)`
      : 'Requires Holt-Winters traffic forecast',
  });

  const available = weighted.filter(c => c.value != null);
  if (available.length === 0) {
    return {
      score: null,
      status: 'insufficient_data',
      formula:
        'Weighted average of available normalized components: Session Normality (35%), UX Smoothness (35%), Navigation Predictability (15%), Traffic Stability (15%).',
      components: weighted,
    };
  }

  const totalWeight = available.reduce((acc, c) => acc + c.weight, 0);
  const rawScore =
    available.reduce((acc, c) => acc + (c.value ?? 0) * c.weight, 0) / Math.max(0.01, totalWeight);
  const score = Math.round(rawScore * 10) / 10;

  return {
    score,
    status: score >= 75 ? 'healthy' : score >= 50 ? 'attention' : 'critical',
    formula:
      'Weighted average of available normalized components: Session Normality (35%), UX Smoothness (35%), Navigation Predictability (15%), Traffic Stability (15%).',
    components: weighted,
  };
}

export function generateExplainableFindings(input: {
  anomalies?: {
    totalAnalyzed: number;
    unusualCount: number;
    anomalyPercentage: number;
    records: Array<{ sessionId: string; anomalyScore: number; classification: string; observations: string[] }>;
    patternBreakdown?: Array<{ type: string; label: string; count: number }>;
    modelVersion?: string;
  };
  clustering?: {
    modelVersion?: string;
    profiles: Array<{
      cluster_id: number;
      label: string;
      size: number;
      share_pct: number;
      description: string;
      representative_sessions?: Array<{ session_id: string }>;
    }>;
    silhouetteScore?: number | null;
  };
  navigation?: {
    modelVersion?: string;
    top3Accuracy?: number | null;
    deviations: Array<{
      session_id: string;
      from_label: string;
      to_label: string;
      observed_share: number;
      expected_top?: string | null;
    }>;
  };
  friction?: {
    modelVersion?: string;
    pages: Array<{
      page: string;
      friction_score: number;
      severity: string;
      loop_hits: number;
      repeat_hits: number;
      error_hits: number;
      suggestions: string[];
    }>;
    highFrictionSessions?: number;
  };
  conversion?: {
    modelVersion?: string;
    rocAuc?: number | null;
    conversionRate?: number | null;
    topDriver?: { feature: string; importance: number; direction: string } | null;
  };
  forecasting?: {
    modelVersion?: string;
    method?: string;
    isFallback?: boolean;
    deviations: Array<{ timestamp: string; actual: number; expected: number; direction: string; z_score: number }>;
  };
}): ExplainableFinding[] {
  const findings: ExplainableFinding[] = [];

  const anom = input.anomalies;
  if (anom && anom.unusualCount > 0) {
    const unusual = anom.records.filter(r => r.classification === 'unusual').slice(0, 4);
    const topPat = anom.patternBreakdown?.[0];
    findings.push({
      id: 'finding-anomalies',
      title: `${anom.unusualCount} Unusual Session(s) Flagged (${anom.anomalyPercentage}%)`,
      priority: anom.anomalyPercentage >= 15 ? 'high' : 'medium',
      category: 'anomaly',
      description: topPat
        ? `Isolation Forest flagged ${anom.unusualCount} of ${anom.totalAnalyzed} analyzed sessions as behavioral outliers, led by ${topPat.label} (${topPat.count} sessions).`
        : `Isolation Forest flagged ${anom.unusualCount} of ${anom.totalAnalyzed} analyzed sessions as statistical outliers relative to website medians.`,
      supportingEvidence: unusual[0]?.observations?.[0] || `${anom.unusualCount} sessions exceeded the Isolation Forest decision boundary.`,
      relatedSessions: unusual.map(u => u.sessionId),
      relatedPages: [],
      modelOrMethod: `Isolation Forest (${anom.modelVersion || 'iforest'})`,
      scoreOrProbability: unusual[0]
        ? `Top score ${unusual[0].anomalyScore.toFixed(3)}`
        : `${anom.anomalyPercentage}% unusual`,
      limitations:
        'Statistical outlier detection highlights unusual pacing or sequence rarity; it does not prove malicious automation.',
      suggestions: [
        'Inspect flagged sessions in User Journey to distinguish automated crawlers from struggling visitors.',
        'Check Master Navigation Graph with Unusual Sessions filter enabled.',
      ],
    });
  }

  const fric = input.friction;
  if (fric && fric.pages.length > 0) {
    const worst = fric.pages[0];
    if (worst.friction_score >= 30) {
      findings.push({
        id: 'finding-ux-friction',
        title: `Elevated UX Friction Indicators on ${worst.page}`,
        priority: worst.friction_score >= 60 ? 'high' : 'medium',
        category: 'friction',
        description: `${worst.page} recorded a friction index of ${worst.friction_score}/100 with ${worst.loop_hits} loop hit(s), ${worst.repeat_hits} repeated action(s), and ${worst.error_hits} error(s).`,
        supportingEvidence: `Adaptive percentile scoring across observed loops, repeats, errors, and transition intervals (${fric.highFrictionSessions ?? 0} high-friction sessions overall).`,
        relatedSessions: [],
        relatedPages: fric.pages.filter(p => p.friction_score >= 30).slice(0, 4).map(p => p.page),
        modelOrMethod: `Adaptive Statistical Friction Scorer (${fric.modelVersion || 'friction'})`,
        scoreOrProbability: `${worst.friction_score}/100 (${worst.severity})`,
        limitations:
          'Reflects observed behavioral friction indicators rather than confirmed user frustration or survey sentiment.',
        suggestions: worst.suggestions.slice(0, 2),
      });
    }
  }

  const nav = input.navigation;
  if (nav && nav.deviations.length > 0) {
    const dev = nav.deviations[0];
    findings.push({
      id: 'finding-nav-deviation',
      title: `Navigation Deviation: ${dev.from_label} → ${dev.to_label}`,
      priority: 'medium',
      category: 'navigation',
      description: `${nav.deviations.length} transition(s) diverged sharply (<8% empirical share) from historical Markov expectations, such as ${dev.from_label} → ${dev.to_label} where ${dev.expected_top || 'another route'} is typically next.`,
      supportingEvidence: `Observed transition share ${(dev.observed_share * 100).toFixed(1)}% vs historical top-3 accuracy ${nav.top3Accuracy != null ? `${(nav.top3Accuracy * 100).toFixed(1)}%` : 'N/A'}.`,
      relatedSessions: Array.from(new Set(nav.deviations.slice(0, 4).map(d => d.session_id).filter(Boolean))),
      relatedPages: [dev.from_label, dev.to_label],
      modelOrMethod: `Markov Chain (${nav.modelVersion || 'markov'})`,
      scoreOrProbability: `${(dev.observed_share * 100).toFixed(1)}% transition share`,
      limitations:
        'First-order Markov probabilities condition primarily on the current node and immediate predecessor.',
      suggestions: [
        `Review links and CTAs on ${dev.from_label} to confirm why visitors diverge to ${dev.to_label}.`,
      ],
    });
  }

  const clust = input.clustering;
  if (clust && clust.profiles.length >= 2) {
    const largest = clust.profiles[0];
    findings.push({
      id: 'finding-cluster-dominant',
      title: `Dominant Visitor Segment: ${largest.label} (${largest.share_pct}%)`,
      priority: 'low',
      category: 'clustering',
      description: `${largest.size} sessions (${largest.share_pct}%) belong to "${largest.label}": ${largest.description}`,
      supportingEvidence: `K-Means discovered ${clust.profiles.length} segments with silhouette score ${clust.silhouetteScore != null ? clust.silhouetteScore.toFixed(3) : 'N/A'}.`,
      relatedSessions: (largest.representative_sessions || []).slice(0, 3).map(r => r.session_id),
      relatedPages: [],
      modelOrMethod: `K-Means + PCA (${clust.modelVersion || 'kmeans'})`,
      scoreOrProbability: `${largest.share_pct}% cohort share`,
      limitations: 'Sessions near cluster boundaries may combine behaviors from adjacent segments.',
      suggestions: [
        'Explore the 2D PCA cluster scatter plot to compare cohort pacing and depth.',
      ],
    });
  }

  const conv = input.conversion;
  if (conv && conv.rocAuc != null && conv.topDriver) {
    findings.push({
      id: 'finding-conversion-driver',
      title: `Top Pre-Conversion Signal: ${conv.topDriver.feature.replace(/_/g, ' ')}`,
      priority: 'medium',
      category: 'conversion',
      description: `Leakage-free Random Forest identified "${conv.topDriver.feature.replace(/_/g, ' ')}" as the strongest pre-goal feature (${conv.topDriver.direction}).`,
      supportingEvidence: `Chronological holdout ROC-AUC ${conv.rocAuc.toFixed(3)} at ${conv.conversionRate != null ? `${(conv.conversionRate * 100).toFixed(1)}%` : 'N/A'} observed conversion rate.`,
      relatedSessions: [],
      relatedPages: [],
      modelOrMethod: `Random Forest Classifier (${conv.modelVersion || 'rf-conv'})`,
      scoreOrProbability: `ROC-AUC ${conv.rocAuc.toFixed(3)}`,
      limitations:
        'Feature importances reflect split contribution across pre-conversion prefixes, not causal uplift.',
      suggestions: [
        'Encourage key pre-conversion engagement steps earlier in the storefront funnel.',
      ],
    });
  }

  const fc = input.forecasting;
  if (fc && fc.deviations.length > 0) {
    const latest = fc.deviations[fc.deviations.length - 1];
    findings.push({
      id: 'finding-forecast-deviation',
      title: `Unexpected Traffic ${latest.direction === 'spike' ? 'Spike' : 'Drop'} Detected`,
      priority: 'high',
      category: 'forecasting',
      description: `Observed traffic (${latest.actual}) deviated by z=${latest.z_score} from the expected ${fc.method || 'Holt-Winters'} baseline (${latest.expected}).`,
      supportingEvidence: `${fc.deviations.length} residual deviation(s) exceeded 2.2 sigma bounds.`,
      relatedSessions: [],
      relatedPages: [],
      modelOrMethod: `Holt-Winters (${fc.modelVersion || 'hw-forecast'})`,
      scoreOrProbability: `z = ${latest.z_score}`,
      limitations: fc.isFallback
        ? 'Forecast used a non-seasonal fallback due to limited historical seasonal cycles.'
        : 'Residual intervals assume stationary variance around seasonal traffic trends.',
      suggestions: [
        'Cross-check traffic spikes against Unusual Sessions to rule out automated bursts.',
      ],
    });
  }

  const priorityRank = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  return findings;
}
