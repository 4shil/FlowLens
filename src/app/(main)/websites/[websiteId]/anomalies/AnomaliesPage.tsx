'use client';
import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import Link from '@/components/common/Link';
import { useAnomaliesQuery, useApi, useDateRange } from '@/components/hooks';
import {
  Activity,
  AlertTriangle,
  BarChart,
  Check,
  Clock,
  Cpu,
  ExternalLink,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
} from '@/components/icons';
import type { MlEvaluationReport } from '@/lib/ml-bridge';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import styles from './AnomaliesPage.module.css';

export function AnomaliesPage({ websiteId }: { websiteId: string }) {
  const { post } = useApi();
  const { dateRange } = useDateRange();

  const [classification, setClassification] = useState<'all' | 'normal' | 'unusual'>('all');
  const [search, setSearch] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<MlEvaluationReport | null>(null);

  const { data, isLoading, error, refetch } = useAnomaliesQuery({
    websiteId,
    classification,
    search: search.trim() || undefined,
  });

  const runAction = async (action: 'train' | 'retrain' | 'analyze' | 'evaluate') => {
    setActionLoading(action);
    setActionMessage(null);
    setActionError(null);
    try {
      const res: any = await post(`/websites/${websiteId}/anomalies`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      });

      if (action === 'evaluate' && res?.evaluation) {
        setEvaluation(res.evaluation);
        setActionMessage('Held-out synthetic benchmark completed.');
      } else if (action === 'train' || action === 'retrain') {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setActionError(ms.message || 'Insufficient training sessions.');
        } else if (ms?.status === 'unavailable' || ms?.status === 'error') {
          setActionError(ms.message || 'ML runtime error.');
        } else {
          setActionMessage(
            `Model ${ms?.model_version || ''} trained on ${ms?.sample_count ?? res?.sessionCount ?? 0} sessions in ${ms?.training_duration_ms ?? 0}ms.`,
          );
        }
      } else if (action === 'analyze') {
        if (res?.status !== 'ok') {
          setActionError(res?.message || 'Unable to analyze sessions.');
        } else {
          setActionMessage(
            `Analyzed ${res.analyzedCount} session(s) using ${res.modelVersion} (${res.inferenceLatencyMs ?? 0}ms).`,
          );
        }
      }
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const summary = data?.summary;
  const modelStatus = data?.modelStatus;
  const records = data?.records || [];
  const jobs = data?.jobs || [];
  const activeJob = jobs.find(j => j.status === 'queued' || j.status === 'running');
  const patternBreakdown = summary?.patternBreakdown || [];
  const maxBucketCount = Math.max(1, ...(summary?.scoreDistribution?.map(b => b.count) || [1]));

  const isTrained = modelStatus?.status === 'trained';

  return (
    <Column gap="3" className={styles.container}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      {/* Summary KPIs */}
      <div className={styles.kpiGrid} data-test="anomalies-summary-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Analyzed Sessions
          </span>
          <span className={styles.kpiValue}>{summary?.totalAnalyzed ?? 0}</span>
        </div>

        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <ShieldAlert size={12} color="#f97316" /> Unusual Sessions
          </span>
          <span className={styles.kpiValue} style={{ color: '#f97316' }}>
            {summary?.unusualCount ?? 0}
          </span>
        </div>

        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <BarChart size={12} /> Anomaly Rate
          </span>
          <span className={styles.kpiValue}>{summary?.anomalyPercentage ?? 0}%</span>
        </div>

        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} color="#38bdf8" /> Model Status
          </span>
          <span className={styles.kpiValue} style={{ fontSize: 16 }}>
            {isTrained ? `Trained (${modelStatus.model_version})` : 'Not Trained'}
          </span>
        </div>

        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Clock size={12} /> Last Analysis
          </span>
          <span className={styles.kpiValue} style={{ fontSize: 14 }}>
            {summary?.lastAnalyzedAt
              ? new Date(summary.lastAnalyzedAt).toLocaleString()
              : 'No runs yet'}
          </span>
        </div>
      </div>

      {/* Action Feedback Banners */}
      {actionMessage && (
        <div
          className={styles.noticeBanner}
          style={{ borderColor: '#22c55e', background: 'rgba(34, 197, 94, 0.12)' }}
          data-test="anomalies-action-success"
        >
          <Check size={14} color="#22c55e" />
          <span>{actionMessage}</span>
        </div>
      )}

      {actionError && (
        <div className={styles.noticeBanner} data-test="anomalies-action-error">
          <AlertTriangle size={14} color="#f97316" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Model Management + Score Distribution */}
      <div className={styles.splitRow}>
        {/* Model Controls & Metadata */}
        <div className={styles.card} data-test="anomalies-model-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--zen-fg)' }}>
              Isolation Forest Model Controls (CPU-Only)
            </span>
            <span style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
              Schema: {modelStatus?.feature_schema_version || '1.0.0'}
            </span>
          </div>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="anomalies-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Training...'
                  : isTrained
                    ? 'Retrain Model'
                    : 'Train Model'}
              </span>
            </button>

            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null || !isTrained}
              onClick={() => runAction('analyze')}
              data-test="anomalies-analyze-btn"
            >
              <Play size={13} />
              <span>
                {actionLoading === 'analyze' ? 'Analyzing...' : 'Analyze Recent Sessions'}
              </span>
            </button>

            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="anomalies-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate Benchmark'}</span>
            </button>

            <button
              type="button"
              className={styles.actionBtn}
              onClick={() => refetch()}
              title="Refresh"
            >
              <RefreshCw size={13} />
            </button>
          </div>

          <ExplainWithAiPanel
            websiteId={websiteId}
            contextType="anomaly"
            title="Isolation Forest Anomaly Explanation"
            compact
            data={{
              totalAnalyzed: summary?.totalAnalyzed ?? 0,
              unusualCount: summary?.unusualCount ?? 0,
              anomalyPercentage: summary?.anomalyPercentage ?? 0,
              patternBreakdown,
              observations: records.filter(r => r.classification === 'unusual').slice(0, 3).flatMap(r => r.observations).slice(0, 5),
            }}
          />

          {!isTrained && (
            <div className={styles.noticeBanner} data-test="anomalies-insufficient-notice">
              <AlertTriangle size={14} color="#f97316" />
              <span>
                Model requires at least {modelStatus?.min_required_samples ?? 15} recorded non-empty
                sessions before anomaly predictions are reported.
              </span>
            </div>
          )}

          {isTrained && modelStatus?.is_preliminary && (
            <div className={styles.noticeBanner} data-test="anomalies-preliminary-notice">
              <AlertTriangle size={14} color="#f97316" />
              <span>
                {modelStatus.preliminary_warning ||
                  `Preliminary model trained on ${modelStatus.sample_count ?? 0} sessions. Collect at least ${modelStatus.recommended_min_samples ?? 50} sessions and retrain for more stable anomaly boundaries.`}
              </span>
            </div>
          )}

          {isTrained && modelStatus && (
            <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)', lineHeight: 1.6 }}>
              <div>
                <strong>Version:</strong> {modelStatus.model_version} &bull;{' '}
                <strong>Contamination:</strong> {modelStatus.contamination} &bull;{' '}
                <strong>Seed:</strong> {modelStatus.random_state}
              </div>
              <div>
                <strong>Training Samples:</strong> {modelStatus.sample_count} &bull;{' '}
                <strong>Train Time:</strong> {modelStatus.training_duration_ms}ms &bull;{' '}
                <strong>Artifact:</strong>{' '}
                {modelStatus.artifact_size_bytes
                  ? `${(modelStatus.artifact_size_bytes / 1024).toFixed(1)} KB`
                  : 'N/A'}
              </div>
              <div>
                <strong>Features ({modelStatus.feature_names?.length ?? 15}):</strong>{' '}
                <span style={{ fontSize: 11 }}>
                  {(modelStatus.feature_names || []).slice(0, 6).join(', ')}...
                </span>
              </div>
              {activeJob && (
                <div style={{ marginTop: 4, color: '#38bdf8' }} data-test="anomalies-active-job">
                  Background job <strong>{activeJob.action}</strong> is {activeJob.status}...
                </div>
              )}
            </div>
          )}
        </div>

        {/* Score Distribution Histogram */}
        <div className={styles.card} data-test="anomalies-score-distribution">
          <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--zen-fg)' }}>
            Anomaly Score Distribution
          </div>
          <div style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
            Scores &ge; 0.50 indicate sessions classified as unusual relative to baseline.
          </div>

          <div className={styles.histogram}>
            {(summary?.scoreDistribution || []).map(item => {
              const heightPct = Math.max(4, Math.round((item.count / maxBucketCount) * 100));
              const isHigh = item.bucket.startsWith('0.6') || item.bucket.startsWith('0.8');
              return (
                <div key={item.bucket} className={styles.barCol}>
                  <span className={styles.barCount}>{item.count}</span>
                  <div
                    className={styles.barFill}
                    style={{
                      height: `${heightPct}%`,
                      background: isHigh ? '#f97316' : '#38bdf8',
                    }}
                  />
                  <span className={styles.barLabel}>{item.bucket}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {patternBreakdown.length > 0 && (
        <div className={styles.card} data-test="anomalies-pattern-breakdown">
          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--zen-fg)' }}>
            Detected Unusual Behavioral Patterns
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {patternBreakdown.map(pat => (
              <span
                key={pat.type}
                style={{
                  background: 'rgba(249, 115, 22, 0.12)',
                  border: '1px solid rgba(249, 115, 22, 0.35)',
                  color: '#f97316',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {pat.label}: {pat.count}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Synthetic Benchmark Evaluation Results (when triggered) */}
      {evaluation && (
        <div className={styles.card} data-test="anomalies-eval-results">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--zen-fg)' }}>
              Held-Out Synthetic Evaluation ({evaluation.test_normal_count} normal,{' '}
              {evaluation.test_unusual_count} unusual)
            </span>
            <span
              className={`${styles.badge}`}
              style={{ background: 'rgba(56,189,248,0.14)', color: '#38bdf8' }}
            >
              Synthetic Benchmark (Isolated from Real Analytics)
            </span>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Precision</th>
                  <th>Recall</th>
                  <th>F1-Score</th>
                  <th>ROC-AUC</th>
                  <th>FPR</th>
                  <th>Confusion Matrix (TN/FP/FN/TP)</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Isolation Forest</strong>
                  </td>
                  <td>{evaluation.isolation_forest.precision}</td>
                  <td>{evaluation.isolation_forest.recall}</td>
                  <td>{evaluation.isolation_forest.f1_score}</td>
                  <td>{evaluation.isolation_forest.roc_auc}</td>
                  <td>{evaluation.isolation_forest.false_positive_rate}</td>
                  <td>
                    {evaluation.isolation_forest.confusion_matrix.tn} /{' '}
                    {evaluation.isolation_forest.confusion_matrix.fp} /{' '}
                    {evaluation.isolation_forest.confusion_matrix.fn} /{' '}
                    {evaluation.isolation_forest.confusion_matrix.tp}
                  </td>
                  <td>{evaluation.isolation_forest.inference_latency_ms}ms</td>
                </tr>
                <tr>
                  <td>Statistical Baseline (p95 &ge; 2)</td>
                  <td>{evaluation.statistical_baseline.precision}</td>
                  <td>{evaluation.statistical_baseline.recall}</td>
                  <td>{evaluation.statistical_baseline.f1_score}</td>
                  <td>{evaluation.statistical_baseline.roc_auc}</td>
                  <td>{evaluation.statistical_baseline.false_positive_rate}</td>
                  <td>
                    {evaluation.statistical_baseline.confusion_matrix.tn} /{' '}
                    {evaluation.statistical_baseline.confusion_matrix.fp} /{' '}
                    {evaluation.statistical_baseline.confusion_matrix.fn} /{' '}
                    {evaluation.statistical_baseline.confusion_matrix.tp}
                  </td>
                  <td>{evaluation.statistical_baseline.inference_latency_ms}ms</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Searchable Analyzed Sessions Table */}
      <div className={styles.card} data-test="anomalies-table-card">
        <div className={styles.tableHeader}>
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--zen-fg)' }}>
            Analyzed Sessions ({records.length})
          </span>

          <div className={styles.buttonRow}>
            <div className={styles.searchWrap}>
              <Search size={13} color="var(--zen-fg-muted)" />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search session ID, device, observation..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                aria-label="Search analyzed sessions"
              />
            </div>

            <select
              className={styles.filterSelect}
              value={classification}
              onChange={e => setClassification(e.target.value as 'all' | 'normal' | 'unusual')}
              aria-label="Filter by classification"
            >
              <option value="all">All Analyzed</option>
              <option value="unusual">Unusual Only</option>
              <option value="normal">Normal Only</option>
            </select>
          </div>
        </div>

        {error ? (
          <div style={{ color: '#ef4444', fontSize: 13 }} data-test="anomalies-error-state">
            Failed to load session anomalies.
          </div>
        ) : isLoading ? (
          <div style={{ padding: 32, display: 'flex', justifyContent: 'center' }}>
            <Loading />
          </div>
        ) : records.length === 0 ? (
          <div
            style={{ padding: 28, textAlign: 'center', color: 'var(--zen-fg-muted)', fontSize: 13 }}
            data-test="anomalies-empty-state"
          >
            No analyzed sessions found for the selected date range and filter. Train the model and
            click &ldquo;Analyze Recent Sessions&rdquo; to score recorded sessions.
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Supporting Behavioral Observations</th>
                  <th>Context</th>
                  <th>Analyzed</th>
                  <th>Journey</th>
                </tr>
              </thead>
              <tbody>
                {records.map(rec => (
                  <tr key={rec.id} data-test={`anomaly-row-${rec.sessionId}`}>
                    <td style={{ fontFamily: 'monospace' }}>{rec.sessionId.slice(0, 8)}...</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          rec.classification === 'unusual'
                            ? styles.badgeUnusual
                            : styles.badgeNormal
                        }`}
                      >
                        {rec.classification}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{rec.anomalyScore.toFixed(3)}</td>
                    <td style={{ maxWidth: 420 }}>
                      {(rec.details?.anomalousPatterns || []).length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
                          {(rec.details?.anomalousPatterns || []).map(pat => (
                            <span
                              key={pat.type}
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: 'rgba(249, 115, 22, 0.14)',
                                color: '#f97316',
                              }}
                            >
                              {pat.label}
                            </span>
                          ))}
                        </div>
                      )}
                      <ul style={{ margin: 0, paddingLeft: 16 }}>
                        {rec.observations.map(obs => (
                          <li key={obs} style={{ marginBottom: 2 }}>
                            {obs}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>{[rec.browser, rec.device].filter(Boolean).join(' / ') || '—'}</td>
                    <td
                      style={{ whiteSpace: 'nowrap', fontSize: 11, color: 'var(--zen-fg-muted)' }}
                    >
                      {new Date(rec.analyzedAt).toLocaleString()}
                    </td>
                    <td>
                      <Link
                        href={`/websites/${websiteId}/user-journey?session=${rec.sessionId}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          color: '#38bdf8',
                          textDecoration: 'none',
                          fontWeight: 600,
                        }}
                      >
                        <span>Inspect</span>
                        <ExternalLink size={11} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Column>
  );
}
