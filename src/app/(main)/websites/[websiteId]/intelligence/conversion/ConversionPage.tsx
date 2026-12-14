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
  Plus,
  RefreshCw,
  Target,
  Trash2,
} from '@/components/icons';
import {
  FeatureImportanceChart,
  type FeatureImportanceItem,
} from '@/components/intelligence/FeatureImportanceChart';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';

export function ConversionPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();

  const [goalName, setGoalName] = useState('');
  const [goalType, setGoalType] = useState<'event' | 'url'>('event');
  const [targetValue, setTargetValue] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, any> | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: [
      'intelligence:conversion',
      { websiteId, start: +dateRange.startDate, end: +dateRange.endDate },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/conversion`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }),
    enabled: Boolean(websiteId),
  });

  const runAction = async (
    action: 'train' | 'retrain' | 'predict' | 'evaluate' | 'save_goal' | 'delete_goal',
    extra: Record<string, unknown> = {},
  ) => {
    setActionLoading(action);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res: any = await post(`/websites/${websiteId}/ml/conversion`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        ...extra,
      });
      if (action === 'save_goal') {
        setGoalName('');
        setTargetValue('');
        setMessage('Conversion goal saved.');
      } else if (action === 'delete_goal') {
        setMessage('Conversion goal removed.');
      } else if (action === 'evaluate' && res?.evaluation) {
        setBenchmark(res.evaluation);
        setMessage('Chronological leakage-free synthetic conversion evaluation completed.');
      } else if (action === 'train' || action === 'retrain') {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setErrorMsg(ms.message || 'Insufficient labelled conversions for Random Forest training.');
        } else if (ms?.status === 'error' || ms?.status === 'unavailable') {
          setErrorMsg(ms.message || 'Conversion model training failed.');
        } else {
          setMessage(
            `Trained ${ms?.model_version || 'rf-conv'} on ${ms?.sample_count ?? 0} sessions (${ms?.positive_count ?? 0} conversions).`,
          );
        }
      } else if (action === 'predict') {
        if (res?.status !== 'ok') {
          setErrorMsg(res?.message || 'Train conversion model first.');
        } else {
          setMessage(`Scored ${res?.predictions?.length ?? 0} sessions.`);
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
  const goals: Array<{
    id: string;
    name: string;
    goalType: 'event' | 'url';
    targetValue: string;
    isActive: boolean;
  }> = data?.goals || [];
  const featureImportances: FeatureImportanceItem[] = data?.featureImportances || [];
  const funnelInsights: Array<{
    feature: string;
    importance: number;
    converter_pre_mean: number;
    non_converter_pre_mean: number;
    direction: string;
  }> = data?.funnelInsights || [];
  const sessionPredictions: Array<{
    session_id: string;
    conversion_probability: number;
    actual_converted: number;
  }> = data?.sessionPredictions || [];

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.kpiGrid} data-test="conversion-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Chronological ROC-AUC
          </span>
          <span className={styles.kpiValue}>
            {metrics?.roc_auc != null ? Number(metrics.roc_auc).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>Leakage-free pre-conversion split</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <BarChart size={12} /> F1 / Precision / Recall
          </span>
          <span className={styles.kpiValue}>
            {metrics?.f1_score != null ? Number(metrics.f1_score).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>
            P: {metrics?.precision ?? '—'} &bull; R: {metrics?.recall ?? '—'}
          </span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} /> Brier Calibration
          </span>
          <span className={styles.kpiValue}>
            {metrics?.brier_score != null ? Number(metrics.brier_score).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>Lower indicates tighter calibration</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Target size={12} /> Historical Conv. Rate
          </span>
          <span className={styles.kpiValue}>
            {metrics?.conversion_rate != null
              ? `${(Number(metrics.conversion_rate) * 100).toFixed(1)}%`
              : '—'}
          </span>
          <span className={styles.kpiSub}>{goals.length} configured goal(s)</span>
        </div>
      </div>

      {message && (
        <div className={`${styles.noticeBanner} ${styles.successBanner}`}>
          <Check size={14} color="#22c55e" />
          <span>{message}</span>
        </div>
      )}
      {errorMsg && (
        <div className={styles.noticeBanner} data-test="conversion-insufficient-notice">
          <AlertTriangle size={14} color="#f59e0b" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Goal Configuration */}
      <div className={styles.card} data-test="conversion-goals-panel">
        <div style={{ fontWeight: 600, fontSize: 14 }}>Conversion Goal Configuration</div>
        <div className={styles.kpiSub}>
          Define target custom events (e.g. <code>complete_order</code>) or destination URLs (e.g.{' '}
          <code>/demo-store/order-confirmation</code>). Only pre-conversion events are used for prediction.
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Goal name (e.g. Order Complete)"
            value={goalName}
            onChange={e => setGoalName(e.target.value)}
            className={styles.filterSelect}
            style={{ minWidth: 180 }}
          />
          <select
            value={goalType}
            onChange={e => setGoalType(e.target.value as 'event' | 'url')}
            className={styles.filterSelect}
            aria-label="Goal type"
          >
            <option value="event">Custom Event Name</option>
            <option value="url">Page URL Path</option>
          </select>
          <input
            type="text"
            placeholder={goalType === 'event' ? 'complete_order' : '/demo-store/order-confirmation'}
            value={targetValue}
            onChange={e => setTargetValue(e.target.value)}
            className={styles.filterSelect}
            style={{ minWidth: 220 }}
          />
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.primaryBtn}`}
            disabled={!goalName.trim() || !targetValue.trim() || actionLoading !== null}
            onClick={() =>
              runAction('save_goal', {
                name: goalName.trim(),
                goalType,
                targetValue: targetValue.trim(),
              })
            }
            data-test="save-conversion-goal-btn"
          >
            <Plus size={13} />
            <span>Add Goal</span>
          </button>
        </div>

        {goals.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {goals.map(g => (
              <span
                key={g.id}
                className={styles.badge}
                style={{
                  background: 'var(--zen-surface-sunken)',
                  border: '1px solid var(--zen-border)',
                  color: 'var(--zen-fg)',
                  padding: '4px 10px',
                }}
              >
                <strong>{g.name}</strong> ({g.goalType}: {g.targetValue})
                <button
                  type="button"
                  aria-label={`Delete goal ${g.name}`}
                  onClick={() => runAction('delete_goal', { goalId: g.id })}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#ef4444',
                    padding: 0,
                    marginLeft: 4,
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <div className={styles.kpiSub}>No conversion goals configured yet.</div>
        )}
      </div>

      {/* Model Controls */}
      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              Random Forest Conversion Predictor (Leakage-Free)
            </div>
            <div className={styles.kpiSub}>
              {isTrained
                ? `${modelStatus.model_version} trained on ${modelStatus.sample_count} sessions.`
                : 'Requires at least 30 labelled sessions with >= 5 converted and >= 5 non-converted examples in chronological splits.'}
            </div>
          </div>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="conversion-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Training...'
                  : isTrained
                    ? 'Retrain Random Forest'
                    : 'Train Conversion Model'}
              </span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="conversion-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate Benchmark'}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="conversion"
          title="Conversion Model & Bottlenecks Explanation"
          compact
          data={{
            rocAuc: metrics?.roc_auc,
            brierScore: metrics?.brier_score,
            conversionRate: metrics?.conversion_rate,
            featureImportances: (data?.featureImportances || []).slice(0, 8),
            funnelInsights: (data?.funnelInsights || []).slice(0, 6),
          }}
        />
      </div>

      {benchmark && (
        <div className={styles.card} data-test="conversion-eval-results">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Synthetic Chronological Conversion Benchmark (n={benchmark.sample_count})
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            Precision: <strong>{benchmark.precision}</strong> &bull; Recall:{' '}
            <strong>{benchmark.recall}</strong> &bull; F1: <strong>{benchmark.f1_score}</strong>{' '}
            &bull; ROC-AUC: <strong>{benchmark.roc_auc}</strong> &bull; Brier:{' '}
            <strong>{benchmark.brier_score}</strong>
          </div>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load conversion intelligence.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.twoColGrid}>
            <div className={styles.card}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Pre-Conversion Feature Importances</div>
              <FeatureImportanceChart items={featureImportances} />
            </div>

            <div className={styles.card} data-test="conversion-funnel-insights">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Pre-Conversion Funnel Insights</div>
              {funnelInsights.length === 0 ? (
                <div className={styles.kpiSub}>
                  Train the Random Forest model to compare pre-conversion behavior vs non-converters.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {funnelInsights.map(ins => (
                    <div
                      key={ins.feature}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        background: 'var(--zen-surface-sunken)',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>
                        {ins.feature.replace(/_/g, ' ')} (importance {(ins.importance * 100).toFixed(1)}%)
                      </div>
                      <div className={styles.kpiSub}>
                        Converters pre-goal mean: <strong>{ins.converter_pre_mean}</strong> vs
                        Non-converters: <strong>{ins.non_converter_pre_mean}</strong> ({ins.direction})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={styles.card} data-test="conversion-predictions-table">
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              Session Conversion Probability Estimates ({sessionPredictions.length})
            </div>
            {sessionPredictions.length === 0 ? (
              <div className={styles.kpiSub}>No session conversion predictions generated yet.</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Predicted Probability</th>
                      <th>Observed Goal Outcome</th>
                      <th>Journey</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionPredictions.slice(0, 40).map(sp => (
                      <tr key={sp.session_id}>
                        <td style={{ fontFamily: 'monospace' }}>
                          {sp.session_id?.slice(0, 10)}...
                        </td>
                        <td>
                          <strong>{(sp.conversion_probability * 100).toFixed(1)}%</strong>
                        </td>
                        <td>
                          <span
                            className={styles.badge}
                            style={{
                              background: sp.actual_converted
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'var(--zen-surface-sunken)',
                              color: sp.actual_converted ? '#10b981' : 'var(--zen-fg-muted)',
                            }}
                          >
                            {sp.actual_converted ? 'Converted' : 'Not Converted'}
                          </span>
                        </td>
                        <td>
                          <Link
                            href={`/websites/${websiteId}/user-journey?session=${sp.session_id}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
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
        </>
      )}
    </Column>
  );
}
