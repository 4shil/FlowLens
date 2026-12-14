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
  Info,
  Play,
  RefreshCw,
} from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import {
  type FrictionPageMetric,
  UxFrictionHeatmap,
} from '@/components/intelligence/UxFrictionHeatmap';

export function UxFrictionPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, any> | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: [
      'intelligence:friction',
      { websiteId, start: +dateRange.startDate, end: +dateRange.endDate },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/friction`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }),
    enabled: Boolean(websiteId),
  });

  const runAction = async (action: 'train' | 'retrain' | 'predict' | 'evaluate') => {
    setActionLoading(action);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res: any = await post(`/websites/${websiteId}/ml/friction`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      });
      if (action === 'evaluate' && res?.evaluation) {
        setBenchmark(res.evaluation);
        setMessage('Synthetic UX friction detection benchmark completed.');
      } else if (action === 'train' || action === 'retrain') {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setErrorMsg(ms.message || 'Insufficient sessions to calibrate friction thresholds.');
        } else if (ms?.status === 'error' || ms?.status === 'unavailable') {
          setErrorMsg(ms.message || 'UX friction calibration error.');
        } else {
          setMessage(
            `Calibrated ${ms?.model_version || 'friction'} across ${ms?.sample_count ?? 0} sessions.`,
          );
        }
      } else if (action === 'predict') {
        if (res?.status !== 'ok') {
          setErrorMsg(res?.message || 'Calibrate UX friction model first.');
        } else {
          setMessage(`Scored ${res?.session_scores?.length ?? 0} sessions for UX friction.`);
        }
      }
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const modelStatus = data?.modelStatus;
  const isTrained = modelStatus?.status === 'trained';
  const metrics = data?.metrics || modelStatus?.evaluation_metrics || {};
  const pages: FrictionPageMetric[] = data?.pages || [];
  const problematicPaths: Array<{
    from_page: string;
    to_page: string;
    transitions: number;
    repeat_count: number;
    rapid_count: number;
    avg_duration_sec: number;
    mean_session_friction: number;
  }> = data?.problematicPaths || [];
  const sessionScores: Array<{
    session_id: string;
    friction_score: number;
    severity: string;
    indicators: Array<{ label: string; detail: string }>;
  }> = data?.sessionScores || [];

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.noticeBanner} style={{ borderColor: 'rgba(56, 189, 248, 0.35)', background: 'rgba(56, 189, 248, 0.08)' }} data-test="friction-methodology-note">
        <Info size={15} color="#38bdf8" style={{ flexShrink: 0 }} />
        <span>
          <strong>Observed Indicators vs. User Frustration:</strong> {data?.methodologyNote}
        </span>
      </div>

      <div className={styles.kpiGrid} data-test="friction-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Mean Friction Score
          </span>
          <span className={styles.kpiValue}>
            {metrics?.mean_friction_score != null ? `${metrics.mean_friction_score}/100` : '—'}
          </span>
          <span className={styles.kpiSub}>Adaptive baseline across sessions</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <AlertTriangle size={12} color="#ef4444" /> High-Friction Sessions
          </span>
          <span className={styles.kpiValue} style={{ color: '#ef4444' }}>
            {metrics?.high_friction_sessions ?? '—'}
          </span>
          <span className={styles.kpiSub}>Score &ge; 60 observed indicators</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <BarChart size={12} /> 90th Percentile
          </span>
          <span className={styles.kpiValue}>
            {metrics?.p90_friction_score != null ? `${metrics.p90_friction_score}/100` : '—'}
          </span>
          <span className={styles.kpiSub}>Moderate: {metrics?.moderate_friction_sessions ?? 0}</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} /> Pages Analyzed
          </span>
          <span className={styles.kpiValue}>{pages.length || metrics?.pages_analyzed || '—'}</span>
          <span className={styles.kpiSub}>
            {isTrained ? modelStatus.model_version : 'Not calibrated'}
          </span>
        </div>
      </div>

      {message && (
        <div className={`${styles.noticeBanner} ${styles.successBanner}`}>
          <Check size={14} color="#22c55e" />
          <span>{message}</span>
        </div>
      )}
      {errorMsg && (
        <div className={styles.noticeBanner}>
          <AlertTriangle size={14} color="#f59e0b" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              UX Friction Detection — Adaptive Statistical Scorer
            </div>
            <div className={styles.kpiSub}>
              Combines navigation loops, consecutive repeats, recorded errors, rapid bursts, and
              transition delays.{' '}
              {isTrained
                ? `Calibrated on ${modelStatus.sample_count} sessions.`
                : `Requires at least ${modelStatus?.min_required_samples ?? 10} sessions.`}
            </div>
          </div>
          <div className={styles.buttonRow}>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="friction-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Analyzing...'
                  : isTrained
                    ? 'Recalibrate & Analyze'
                    : 'Calibrate Friction'}
              </span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null || !isTrained}
              onClick={() => runAction('predict')}
              data-test="friction-predict-btn"
            >
              <Play size={13} />
              <span>{actionLoading === 'predict' ? 'Scoring...' : 'Score Recent Sessions'}</span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="friction-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate Scenarios'}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="friction"
          title="UX Friction Usability Analysis"
          compact
          data={{
            meanFrictionScore: metrics?.mean_friction_score,
            highFrictionSessions: metrics?.high_friction_sessions ?? 0,
            pages: pages.slice(0, 6),
            page: pages[0] || null,
          }}
        />
      </div>

      {benchmark && (
        <div className={styles.card} data-test="friction-eval-results">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Labelled Synthetic Friction Scenario Benchmark (n={benchmark.test_samples})
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            Precision: <strong>{benchmark.precision}</strong> &bull; Recall:{' '}
            <strong>{benchmark.recall}</strong> &bull; F1: <strong>{benchmark.f1_score}</strong>{' '}
            &bull; ROC-AUC: <strong>{benchmark.roc_auc}</strong>
          </div>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load UX friction analysis.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.card}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Page-Level UX Friction Heatmap</div>
            <div className={styles.kpiSub}>
              Click any page row to inspect observed friction indicators and improvement suggestions.
            </div>
            <UxFrictionHeatmap pages={pages} />
          </div>

          <div className={styles.twoColGrid}>
            <div className={styles.card} data-test="friction-paths-table">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Problematic Navigation Paths</div>
              {problematicPaths.length === 0 ? (
                <div className={styles.kpiSub}>No elevated-friction paths flagged yet.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Path</th>
                        <th>Mean Friction</th>
                        <th>Repeats / Rapid</th>
                        <th>Avg Gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {problematicPaths.slice(0, 12).map((p, idx) => (
                        <tr key={`${p.from_page}-${p.to_page}-${idx}`}>
                          <td>
                            {p.from_page} &rarr; <strong>{p.to_page}</strong>
                            <div className={styles.kpiSub}>{p.transitions} transitions</div>
                          </td>
                          <td style={{ fontWeight: 700 }}>{p.mean_session_friction}</td>
                          <td>
                            {p.repeat_count} repeat / {p.rapid_count} rapid
                          </td>
                          <td>{p.avg_duration_sec}s</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className={styles.card} data-test="friction-sessions-table">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Session Friction Scores</div>
              {sessionScores.length === 0 ? (
                <div className={styles.kpiSub}>No scored sessions yet.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Session</th>
                        <th>Score</th>
                        <th>Observed Indicators</th>
                        <th>Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessionScores.slice(0, 20).map(sc => (
                        <tr key={sc.session_id}>
                          <td style={{ fontFamily: 'monospace' }}>
                            {sc.session_id?.slice(0, 8)}...
                          </td>
                          <td>
                            <span
                              className={styles.badge}
                              style={{
                                background:
                                  sc.severity === 'high'
                                    ? 'rgba(239, 68, 68, 0.14)'
                                    : sc.severity === 'moderate'
                                      ? 'rgba(245, 158, 11, 0.14)'
                                      : 'rgba(16, 185, 129, 0.14)',
                                color:
                                  sc.severity === 'high'
                                    ? '#ef4444'
                                    : sc.severity === 'moderate'
                                      ? '#f59e0b'
                                      : '#10b981',
                              }}
                            >
                              {sc.friction_score} ({sc.severity})
                            </span>
                          </td>
                          <td>
                            {sc.indicators.length === 0 ? (
                              <span className={styles.kpiSub}>Low observed friction</span>
                            ) : (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {sc.indicators.map(ind => (
                                  <span
                                    key={ind.label}
                                    className={styles.badge}
                                    style={{
                                      background: 'var(--zen-surface-sunken)',
                                      color: 'var(--zen-fg-muted)',
                                    }}
                                  >
                                    {ind.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td>
                            <Link
                              href={`/websites/${websiteId}/user-journey?session=${sc.session_id}`}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <span>Journey</span>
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
          </div>
        </>
      )}
    </Column>
  );
}
