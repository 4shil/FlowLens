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
  Play,
  RefreshCw,
} from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import {
  type MarkovTransitionItem,
  PredictiveNavigationTree,
} from '@/components/intelligence/PredictiveNavigationTree';

export function JourneyPredictorPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, any> | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: [
      'intelligence:predictor',
      { websiteId, start: +dateRange.startDate, end: +dateRange.endDate },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/navigation`, {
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
      const res: any = await post(`/websites/${websiteId}/ml/navigation`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      });
      if (action === 'evaluate' && res?.evaluation) {
        setBenchmark(res.evaluation);
        setMessage('Held-out synthetic Markov evaluation completed.');
      } else if (action === 'train' || action === 'retrain') {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setErrorMsg(ms.message || 'Insufficient sessions to train Markov predictor.');
        } else if (ms?.status === 'error' || ms?.status === 'unavailable') {
          setErrorMsg(ms.message || 'Navigation predictor error.');
        } else {
          setMessage(
            `Trained ${ms?.model_version || 'markov'} across ${ms?.sample_count ?? 0} sessions.`,
          );
        }
      } else if (action === 'predict') {
        if (res?.status !== 'ok') {
          setErrorMsg(res?.message || 'Train navigation predictor first.');
        } else {
          setMessage(`Scored ${res?.session_predictions?.length ?? 0} session sequences.`);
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
  const topNodes: Array<{
    node_id: string;
    label: string;
    visits: number;
    predictions: MarkovTransitionItem[];
  }> = data?.topNodes || [];
  const transitionProbs: Record<string, MarkovTransitionItem[]> = data?.transitionProbs || {};
  const deviations: Array<{
    session_id: string;
    step: number;
    from_label: string;
    to_label: string;
    observed_share: number;
    expected_top: string | null;
    expected_share: number;
  }> = data?.deviations || [];

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.kpiGrid} data-test="predictor-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Held-Out Top-1 Acc
          </span>
          <span className={styles.kpiValue}>
            {metrics?.top_1_accuracy != null
              ? `${(Number(metrics.top_1_accuracy) * 100).toFixed(1)}%`
              : '—'}
          </span>
          <span className={styles.kpiSub}>Next-step exact match on held-out 20%</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <GitBranch size={12} /> Held-Out Top-3 Acc
          </span>
          <span className={styles.kpiValue}>
            {metrics?.top_3_accuracy != null
              ? `${(Number(metrics.top_3_accuracy) * 100).toFixed(1)}%`
              : '—'}
          </span>
          <span className={styles.kpiSub}>Actual step in top-3 ranked predictions</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <BarChart size={12} /> MRR
          </span>
          <span className={styles.kpiValue}>
            {metrics?.mrr != null ? Number(metrics.mrr).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>Mean Reciprocal Rank</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} /> Transition Vocab
          </span>
          <span className={styles.kpiValue}>{metrics?.vocab_size ?? '—'}</span>
          <span className={styles.kpiSub}>{metrics?.total_transitions ?? 0} learned transitions</span>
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
              Journey Predictor — Markov Chain Transition Engine
            </div>
            <div className={styles.kpiSub}>
              Learns chronological transition probabilities with Laplace smoothing and 2-hop backoff.{' '}
              {isTrained
                ? `Model ${modelStatus.model_version} trained on ${modelStatus.sample_count} sessions.`
                : `Requires at least ${modelStatus?.min_required_samples ?? 15} sessions.`}
            </div>
          </div>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="predictor-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Training...'
                  : isTrained
                    ? 'Retrain Markov Model'
                    : 'Train Markov Model'}
              </span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null || !isTrained}
              onClick={() => runAction('predict')}
              data-test="predictor-predict-btn"
            >
              <Play size={13} />
              <span>{actionLoading === 'predict' ? 'Scoring...' : 'Detect Deviations'}</span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="predictor-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate Top-K'}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="navigation"
          title="Markov Navigation & Path Deviations"
          compact
          data={{
            top1Accuracy: metrics?.top_1_accuracy,
            top3Accuracy: metrics?.top_3_accuracy,
            mrr: metrics?.mrr,
            deviationCount: data?.deviations?.length ?? 0,
            deviations: (data?.deviations || []).slice(0, 6),
            topNodes: (data?.topNodes || []).slice(0, 6),
          }}
        />
      </div>

      {benchmark && (
        <div className={styles.card} data-test="predictor-eval-results">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Held-Out Synthetic Markov Benchmark ({benchmark.evaluated_transitions} transitions)
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            Top-1 Accuracy: <strong>{((benchmark.top_1_accuracy || 0) * 100).toFixed(1)}%</strong>{' '}
            &bull; Top-3 Accuracy:{' '}
            <strong>{((benchmark.top_3_accuracy || 0) * 100).toFixed(1)}%</strong> &bull; MRR:{' '}
            <strong>{benchmark.mrr}</strong>
          </div>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load navigation prediction data.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.card}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Interactive Predictive Navigation Tree</div>
            <div className={styles.kpiSub}>
              Select or click any node to branch 2 steps ahead using learned Markov transition probabilities.
            </div>
            <PredictiveNavigationTree transitionProbs={transitionProbs} topNodes={topNodes} />
          </div>

          <div className={styles.twoColGrid}>
            <div className={styles.card} data-test="predictor-ranked-table">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Ranked Next-Page Predictions</div>
              {topNodes.length === 0 ? (
                <div className={styles.kpiSub}>No transition probabilities learned yet.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Current Page / Event</th>
                        <th>Top Predicted Next Steps</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topNodes.slice(0, 12).map(node => (
                        <tr key={node.node_id}>
                          <td>
                            <strong>{node.label}</strong>
                            <div className={styles.kpiSub}>{node.visits} visits</div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {(node.predictions || []).map(p => (
                                <span
                                  key={p.target_node}
                                  className={styles.badge}
                                  style={{
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    color: '#10b981',
                                  }}
                                >
                                  {p.target_label} ({(p.probability * 100).toFixed(1)}%)
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className={styles.card} data-test="predictor-deviations-table">
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                Navigation Pattern Deviations ({deviations.length})
              </div>
              <div className={styles.kpiSub}>
                Transitions occurring in &lt;8% of historical traffic from that source node.
              </div>
              {deviations.length === 0 ? (
                <div className={styles.kpiSub}>No unusual navigation deviations flagged.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Session</th>
                        <th>Observed Transition</th>
                        <th>Expected Top</th>
                        <th>Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deviations.slice(0, 20).map((d, idx) => (
                        <tr key={`${d.session_id}-${d.step}-${idx}`}>
                          <td style={{ fontFamily: 'monospace' }}>
                            {d.session_id?.slice(0, 8)}...
                          </td>
                          <td>
                            {d.from_label} &rarr; <strong>{d.to_label}</strong>
                            <div className={styles.kpiSub}>
                              Observed share: {(d.observed_share * 100).toFixed(1)}%
                            </div>
                          </td>
                          <td>
                            {d.expected_top || '—'}
                            {d.expected_top && (
                              <div className={styles.kpiSub}>
                                {(d.expected_share * 100).toFixed(1)}% usual
                              </div>
                            )}
                          </td>
                          <td>
                            <Link
                              href={`/websites/${websiteId}/user-journey?session=${d.session_id}`}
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
