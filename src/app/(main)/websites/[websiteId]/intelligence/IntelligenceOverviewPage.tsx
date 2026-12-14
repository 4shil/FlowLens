'use client';

import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import Link from '@/components/common/Link';
import { useApi, useDateRange } from '@/components/hooks';
import {
  Activity,
  AlertTriangle,
  BarChart,
  Check,
  Cpu,
  ExternalLink,
  GitBranch,
  Layers,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from '@/components/icons';
import { AiVisualizationRenderer } from '@/components/ai/AiVisualizationRenderer';
import styles from '@/components/intelligence/Intelligence.module.css';
import { PcaClusterScatter } from '@/components/intelligence/PcaClusterScatter';
import { PredictiveNavigationTree } from '@/components/intelligence/PredictiveNavigationTree';
import { TrafficForecastChart } from '@/components/intelligence/TrafficForecastChart';
import type { AiBriefingPayload, CrossModelInsight } from '@/lib/ai/briefing';
import type {
  BehavioralHealthBreakdown,
  ExplainableFinding,
} from '@/lib/intelligence-insights';

export function IntelligenceOverviewPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [runningAll, setRunningAll] = useState(false);
  const [generatingBrief, setGeneratingBrief] = useState(false);
  const [briefOverride, setBriefOverride] = useState<AiBriefingPayload | null>(null);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickAnswer, setQuickAnswer] = useState<{
    content: string;
    model: string;
    visualizations?: any[];
    citations?: Array<{ label: string; href: string; source: string }>;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: [
      'intelligence:overview',
      { websiteId, start: +dateRange.startDate, end: +dateRange.endDate },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/overview`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }),
    enabled: Boolean(websiteId),
  });

  const handleTrainCorePipeline = async () => {
    setRunningAll(true);
    setFeedback(null);
    const modelTypes = [
      'anomaly_detection',
      'clustering',
      'navigation_prediction',
      'ux_friction',
      'traffic_forecasting',
    ];
    try {
      for (const modelType of modelTypes) {
        await post(`/websites/${websiteId}/ml/models`, {
          modelType,
          action: 'train',
          startAt: +dateRange.startDate,
          endAt: +dateRange.endDate,
        }).catch(() => undefined);
      }
      await post(`/websites/${websiteId}/anomalies`, {
        action: 'analyze',
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }).catch(() => undefined);
      setFeedback('Refreshed behavioral models and session intelligence.');
      setBriefOverride(null);
      await refetch();
    } finally {
      setRunningAll(false);
    }
  };

  const handleGenerateBriefing = async () => {
    setGeneratingBrief(true);
    try {
      const res: any = await post(`/websites/${websiteId}/ai/briefing`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        forceRefresh: true,
      });
      if (res?.briefing) {
        setBriefOverride(res.briefing);
      }
    } finally {
      setGeneratingBrief(false);
    }
  };

  const handleQuickAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim() || quickLoading) return;
    setQuickLoading(true);
    try {
      const res: any = await post(`/websites/${websiteId}/ai/chat`, {
        message: quickPrompt.trim(),
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        stream: false,
      });
      setQuickAnswer(res);
      setQuickPrompt('');
    } finally {
      setQuickLoading(false);
    }
  };

  const health: BehavioralHealthBreakdown | undefined = data?.health;
  const briefing: AiBriefingPayload | undefined = briefOverride || data?.aiBriefing;
  const crossModelInsights: CrossModelInsight[] =
    briefing?.crossModelInsights || data?.crossModelInsights || [];
  const aiConfigured: boolean = Boolean(data?.aiConfigured);
  const findings: ExplainableFinding[] = data?.findings || [];
  const models: Array<Record<string, any>> = data?.models || [];
  const anomSummary = data?.anomalies?.summary;
  const timeline: Array<{ date: string; total: number; unusual: number; rate: number }> =
    anomSummary?.timeline || [];
  const clusterProfiles = data?.clustering?.profiles || [];
  const clusterPoints = data?.clustering?.points || [];
  const frictionPages = data?.friction?.pages || [];
  const frictionMetrics = data?.friction?.metrics || {};
  const convMetrics = data?.conversion?.metrics || {};
  const forecastData = data?.forecasting || {};
  const navData = data?.navigation || {};

  const healthColor =
    health?.status === 'healthy'
      ? '#10b981'
      : health?.status === 'attention'
        ? '#f59e0b'
        : health?.status === 'critical'
          ? '#ef4444'
          : 'var(--zen-fg-muted)';

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              FlowLens AI Intelligence Overview
            </div>
            <div className={styles.kpiSub}>
              AI-synthesized behavioral intelligence grounded strictly in FlowLens ML models and
              recorded telemetry.
            </div>
          </div>
          <div className={styles.buttonRow}>
            <Link
              href={`/websites/${websiteId}/ai/ask`}
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
            >
              <MessageSquare size={13} />
              <span>Ask FlowLens</span>
            </Link>
            <Link href={`/websites/${websiteId}/ai/insights`} className={styles.actionBtn}>
              Insight Centre
            </Link>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={runningAll}
              onClick={handleTrainCorePipeline}
              data-test="intelligence-run-all-btn"
            >
              <Cpu size={13} />
              <span>{runningAll ? 'Running ML Pipeline...' : 'Refresh All Models'}</span>
            </button>
            <Link href={`/websites/${websiteId}/intelligence/models`} className={styles.actionBtn}>
              Model Management
            </Link>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div className={`${styles.noticeBanner} ${styles.successBanner}`}>
          <Check size={14} color="#22c55e" />
          <span>{feedback}</span>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load behavioral intelligence overview.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 36 }}>
          <Loading />
        </div>
      ) : (
        <>
          {/* Headline Intelligence KPIs */}
          {/* AI Website Intelligence Briefing + Contextual Quick Assistant */}
          <div className={styles.twoColGrid}>
            <div className={styles.card} data-test="ai-intelligence-briefing-card">
              <div className={styles.toolbar}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    AI Website Intelligence Briefing
                  </div>
                  <div className={styles.kpiSub}>
                    {briefing?.mode === 'llm'
                      ? `External LLM (${briefing.modelId})${briefing.cached ? ' · Cached' : ''}`
                      : 'Deterministic ML Synthesis'}
                    {briefing?.generatedAt ? ` · ${briefing.generatedAt.slice(0, 16).replace('T', ' ')}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.actionBtn}
                  onClick={handleGenerateBriefing}
                  disabled={generatingBrief}
                  data-test="generate-ai-briefing-btn"
                >
                  <Sparkles size={12} />
                  <span>
                    {generatingBrief
                      ? 'Synthesizing...'
                      : aiConfigured
                        ? 'Generate / Refresh AI Briefing'
                        : 'Refresh Briefing'}
                  </span>
                </button>
              </div>
              {briefing ? (
                <>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{briefing.headline}</div>
                  <div style={{ fontSize: 12.5, whiteSpace: 'pre-wrap', lineHeight: 1.55, color: 'var(--zen-fg)' }}>
                    {briefing.summaryMd}
                  </div>
                  {briefing.fallbackNotice && (
                    <div className={styles.kpiSub} style={{ fontStyle: 'italic' }}>
                      {briefing.fallbackNotice}{' '}
                      {!aiConfigured && (
                        <Link href="/settings/ai" style={{ color: 'var(--zen-primary)' }}>
                          Configure AI Provider &rarr;
                        </Link>
                      )}
                    </div>
                  )}
                  {briefing.recommendedActions?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {briefing.recommendedActions.map((act, idx) => (
                        <Link
                          key={idx}
                          href={act.targetHref}
                          className={styles.badge}
                          style={{
                            background: 'var(--zen-surface-sunken)',
                            color: 'var(--zen-primary)',
                            textDecoration: 'none',
                          }}
                        >
                          {act.impact}: {act.title} &rarr;
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.kpiSub}>
                  Refresh models to generate behavioral briefing insights.
                </div>
              )}
            </div>

            <div className={styles.card} data-test="overview-quick-ai-assistant">
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Contextual AI Analyst</div>
                <Link href={`/websites/${websiteId}/ai/ask`} style={{ fontSize: 12 }}>
                  Full Workspace &rarr;
                </Link>
              </div>
              <div className={styles.kpiSub}>
                Ask a quick question grounded in all 6 ML engines and website telemetry.
              </div>
              <form onSubmit={handleQuickAsk} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  className={styles.textInput}
                  style={{ flex: 1 }}
                  value={quickPrompt}
                  onChange={e => setQuickPrompt(e.target.value)}
                  placeholder="e.g. Why is UX friction elevated on checkout?"
                />
                <button
                  type="submit"
                  className={`${styles.actionBtn} ${styles.primaryBtn}`}
                  disabled={quickLoading || !quickPrompt.trim()}
                >
                  {quickLoading ? 'Asking...' : 'Ask'}
                </button>
              </form>
              {quickAnswer ? (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--zen-surface-sunken)',
                    fontSize: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ whiteSpace: 'pre-wrap' }}>{quickAnswer.content}</div>
                  {quickAnswer.visualizations?.[0] && (
                    <AiVisualizationRenderer spec={quickAnswer.visualizations[0]} compact />
                  )}
                  {quickAnswer.citations && quickAnswer.citations.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {quickAnswer.citations.map(c => (
                        <Link key={c.href} href={c.href} style={{ fontSize: 11 }}>
                          {c.label} &rarr;
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {['Which pages have the highest friction?', 'Explain model health status'].map(q => (
                    <button
                      key={q}
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => setQuickPrompt(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {crossModelInsights.length > 0 && (
            <div className={styles.card} data-test="cross-model-insights-grid">
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  Cross-Model Behavioral Insights ({crossModelInsights.length})
                </div>
                <Link href={`/websites/${websiteId}/ai/insights`} style={{ fontSize: 12 }}>
                  Manage in Insight Centre &rarr;
                </Link>
              </div>
              <div className={styles.twoColGrid}>
                {crossModelInsights.slice(0, 4).map(ci => (
                  <div
                    key={ci.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--zen-surface-sunken)',
                      borderLeft: `3px solid ${ci.severity === 'high' ? '#ef4444' : ci.severity === 'medium' ? '#f59e0b' : '#2563eb'}`,
                      fontSize: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong>{ci.title}</strong>
                      <span className={styles.kpiSub}>{ci.enginesInvolved.join(' + ')}</span>
                    </div>
                    <div>
                      <strong>Facts:</strong> {ci.measuredFacts}
                    </div>
                    <div className={styles.kpiSub}>
                      <strong>Models:</strong> {ci.modelPredictions}
                    </div>
                    <div className={styles.kpiSub}>
                      <strong>Note:</strong> {ci.interpretationNote}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={styles.kpiGrid} data-test="intelligence-overview-kpis">
            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <Activity size={12} /> Behavioral Health
              </span>
              <span className={styles.kpiValue} style={{ color: healthColor }}>
                {health?.score != null ? `${health.score}/100` : '—'}
              </span>
              <span className={styles.kpiSub}>
                {health?.status === 'insufficient_data'
                  ? 'Train models to compute score'
                  : `Status: ${health?.status}`}
              </span>
            </div>

            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <ShieldAlert size={12} color="#f97316" /> Unusual Sessions
              </span>
              <span className={styles.kpiValue} style={{ color: '#f97316' }}>
                {anomSummary?.unusualCount ?? 0} ({anomSummary?.anomalyPercentage ?? 0}%)
              </span>
              <span className={styles.kpiSub}>
                Out of {anomSummary?.totalAnalyzed ?? 0} analyzed sessions
              </span>
            </div>

            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <Layers size={12} /> Visitor Clusters
              </span>
              <span className={styles.kpiValue}>{clusterProfiles.length || '—'}</span>
              <span className={styles.kpiSub}>
                {clusterProfiles[0]
                  ? `Top: ${clusterProfiles[0].label} (${clusterProfiles[0].share_pct}%)`
                  : 'Run K-Means clustering'}
              </span>
            </div>

            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <AlertTriangle size={12} /> UX Friction Index
              </span>
              <span className={styles.kpiValue}>
                {frictionMetrics?.mean_friction_score != null
                  ? `${frictionMetrics.mean_friction_score}/100`
                  : '—'}
              </span>
              <span className={styles.kpiSub}>
                {frictionMetrics?.high_friction_sessions ?? 0} high-friction session(s)
              </span>
            </div>

            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <Target size={12} /> Conversion AUC
              </span>
              <span className={styles.kpiValue}>
                {convMetrics?.roc_auc != null ? Number(convMetrics.roc_auc).toFixed(3) : '—'}
              </span>
              <span className={styles.kpiSub}>
                {convMetrics?.conversion_rate != null
                  ? `Rate ${(Number(convMetrics.conversion_rate) * 100).toFixed(1)}%`
                  : 'Configure goals to train'}
              </span>
            </div>

            <div className={styles.card}>
              <span className={styles.kpiLabel}>
                <TrendingUp size={12} /> Next Forecast
              </span>
              <span className={styles.kpiValue}>
                {forecastData?.forecast?.[0]?.predicted != null
                  ? forecastData.forecast[0].predicted
                  : '—'}
              </span>
              <span className={styles.kpiSub}>
                {forecastData?.deviations?.length
                  ? `${forecastData.deviations.length} traffic deviation(s)`
                  : forecastData?.method || 'Run Holt-Winters'}
              </span>
            </div>
          </div>

          {/* Transparent Behavioral Health Formula & Model Status Strip */}
          <div className={styles.twoColGrid}>
            <div className={styles.card} data-test="intelligence-health-breakdown">
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                Transparent Behavioral Health Calculation
              </div>
              <div className={styles.kpiSub}>{health?.formula}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(health?.components || []).map(c => (
                  <div
                    key={c.key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12,
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'var(--zen-surface-sunken)',
                    }}
                  >
                    <div>
                      <strong>{c.label}</strong> ({Math.round(c.weight * 100)}%)
                      <div className={styles.kpiSub}>{c.detail}</div>
                    </div>
                    <strong>{c.value != null ? c.value : 'N/A'}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.card} data-test="intelligence-model-health-strip">
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Model Health &amp; Training Status</div>
                <Link href={`/websites/${websiteId}/intelligence/models`} style={{ fontSize: 12 }}>
                  Manage &rarr;
                </Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {models.map(m => {
                  const isTrained = m.status === 'trained';
                  const color =
                    !isTrained
                      ? 'var(--zen-fg-muted)'
                      : m.is_preliminary
                        ? '#f59e0b'
                        : '#10b981';
                  return (
                    <div
                      key={m.model_type}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 12,
                        padding: '6px 8px',
                        borderRadius: 8,
                        background: 'var(--zen-surface-sunken)',
                      }}
                    >
                      <div>
                        <strong>{m.display_name}</strong>
                        <div className={styles.kpiSub}>{m.algorithm}</div>
                      </div>
                      <span
                        className={styles.badge}
                        style={{
                          background: 'var(--zen-surface)',
                          border: '1px solid var(--zen-border)',
                          color,
                        }}
                      >
                        {isTrained
                          ? `${m.model_version} (${m.sample_count})`
                          : m.status || 'untrained'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Explainable Behavioral Findings */}
          <div className={styles.card} data-test="intelligence-findings-card">
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              Explainable Behavioral Findings ({findings.length})
            </div>
            {findings.length === 0 ? (
              <div className={styles.kpiSub}>
                No automated findings generated yet. Record sessions and train the models above.
              </div>
            ) : (
              <div className={styles.twoColGrid}>
                {findings.map(f => {
                  const prioColor =
                    f.priority === 'high'
                      ? '#ef4444'
                      : f.priority === 'medium'
                        ? '#f59e0b'
                        : '#2563eb';
                  return (
                    <div
                      key={f.id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--fl-border-subtle, var(--zen-border))',
                        borderLeft: `4px solid ${prioColor}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{f.title}</strong>
                        <span
                          className={styles.badge}
                          style={{ background: `${prioColor}18`, color: prioColor }}
                        >
                          {f.scoreOrProbability}
                        </span>
                      </div>
                      <div style={{ color: 'var(--zen-fg)' }}>{f.description}</div>
                      <div className={styles.kpiSub}>
                        <strong>Evidence:</strong> {f.supportingEvidence}
                      </div>
                      <div className={styles.kpiSub}>
                        <strong>Method:</strong> {f.modelOrMethod}
                      </div>
                      <div className={styles.kpiSub}>
                        <strong>Limitations:</strong> {f.limitations}
                      </div>
                      {f.suggestions.length > 0 && (
                        <div className={styles.kpiSub}>
                          <strong>Suggestion:</strong> {f.suggestions[0]}
                        </div>
                      )}
                      {f.relatedSessions.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {f.relatedSessions.slice(0, 3).map(sid => (
                            <Link
                              key={sid}
                              href={`/websites/${websiteId}/user-journey?session=${sid}`}
                              style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              {sid.slice(0, 8)} <ExternalLink size={10} />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive PCA Clusters + Predicted Navigation Paths */}
          <div className={styles.twoColGrid}>
            <div className={styles.card}>
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Visitor Behavioural Clusters (PCA)</div>
                <Link href={`/websites/${websiteId}/intelligence/clusters`} style={{ fontSize: 12 }}>
                  Explore &rarr;
                </Link>
              </div>
              <PcaClusterScatter
                points={clusterPoints}
                profiles={clusterProfiles}
                explainedVariance={data?.clustering?.explainedVariance || []}
                websiteId={websiteId}
                height={250}
              />
            </div>

            <div className={styles.card}>
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  Interactive Predicted Navigation Paths
                </div>
                <Link href={`/websites/${websiteId}/intelligence/predictor`} style={{ fontSize: 12 }}>
                  Predictor &rarr;
                </Link>
              </div>
              <PredictiveNavigationTree
                transitionProbs={navData.transitionProbs || {}}
                topNodes={navData.topNodes || []}
              />
            </div>
          </div>

          {/* Traffic Forecast + Unusual Activity Timeline */}
          <div className={styles.twoColGrid}>
            <div className={styles.card}>
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  Traffic Forecast &amp; Historical Baseline
                </div>
                <Link href={`/websites/${websiteId}/intelligence/forecasting`} style={{ fontSize: 12 }}>
                  Forecasting &rarr;
                </Link>
              </div>
              <TrafficForecastChart
                historical={forecastData.historical || []}
                forecast={forecastData.forecast || []}
                height={230}
              />
            </div>

            <div className={styles.card} data-test="intelligence-unusual-timeline">
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Unusual Activity &amp; Friction Snapshot</div>
                <Link href={`/websites/${websiteId}/anomalies`} style={{ fontSize: 12 }}>
                  Anomalies &rarr;
                </Link>
              </div>
              {timeline.length === 0 ? (
                <div className={styles.kpiSub}>No analyzed anomaly timeline buckets yet.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Analyzed</th>
                        <th>Unusual</th>
                        <th>Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timeline.slice(-7).map(t => (
                        <tr key={t.date}>
                          <td style={{ fontFamily: 'monospace' }}>{t.date}</td>
                          <td>{t.total}</td>
                          <td style={{ color: t.unusual > 0 ? '#f97316' : undefined }}>{t.unusual}</td>
                          <td>{t.rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {frictionPages.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div className={styles.kpiLabel} style={{ marginBottom: 4 }}>
                    <BarChart size={11} /> Top Friction Pages
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {frictionPages.slice(0, 5).map((p: any) => (
                      <Link
                        key={p.page}
                        href={`/websites/${websiteId}/intelligence/friction`}
                        className={styles.badge}
                        style={{
                          background: 'var(--zen-surface-sunken)',
                          color: p.friction_score >= 60 ? '#ef4444' : 'var(--zen-fg)',
                          textDecoration: 'none',
                        }}
                      >
                        {p.page}: {p.friction_score}/100
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </Column>
  );
}
