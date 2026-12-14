'use client';

import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useApi, useDateRange } from '@/components/hooks';
import {
  Activity,
  AlertTriangle,
  BarChart,
  Check,
  Cpu,
  RefreshCw,
  TrendingUp,
} from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import {
  type ForecastFuturePoint,
  type ForecastHistoricalPoint,
  TrafficForecastChart,
} from '@/components/intelligence/TrafficForecastChart';

export function ForecastingPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();

  const [granularity, setGranularity] = useState<'auto' | 'hour' | 'day'>('auto');
  const [horizon, setHorizon] = useState<number>(14);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, any> | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: [
      'intelligence:forecast',
      { websiteId, start: +dateRange.startDate, end: +dateRange.endDate },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/forecast`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }),
    enabled: Boolean(websiteId),
  });

  const runAction = async (action: 'train' | 'retrain' | 'evaluate') => {
    setActionLoading(action);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res: any = await post(`/websites/${websiteId}/ml/forecast`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        granularity,
        horizon,
      });
      if (action === 'evaluate' && res?.evaluation) {
        setBenchmark(res.evaluation);
        setMessage('Synthetic Holt-Winters vs naive baseline benchmark completed.');
      } else {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setErrorMsg(ms.message || 'Insufficient historical traffic buckets for forecasting.');
        } else if (ms?.status === 'error' || ms?.status === 'unavailable') {
          setErrorMsg(ms.message || 'Forecasting runtime error.');
        } else {
          setMessage(
            `Generated ${ms?.model_version || 'forecast'} (${res?.bucketCount ?? ms?.sample_count ?? 0} buckets).`,
          );
        }
      }
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Forecast action failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const modelStatus = data?.modelStatus;
  const isTrained = modelStatus?.status === 'trained';
  const metrics = data?.metrics || modelStatus?.evaluation_metrics || {};
  const historical: ForecastHistoricalPoint[] = data?.historical || [];
  const forecast: ForecastFuturePoint[] = data?.forecast || [];
  const deviations: Array<{
    timestamp: string;
    actual: number;
    expected: number;
    z_score: number;
    direction: string;
  }> = data?.deviations || [];

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.kpiGrid} data-test="forecast-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <TrendingUp size={12} /> Holdout MAE
          </span>
          <span className={styles.kpiValue}>
            {metrics?.mae != null ? metrics.mae : '—'}
          </span>
          <span className={styles.kpiSub}>Naive baseline MAE: {metrics?.naive_mae ?? '—'}</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Holdout RMSE
          </span>
          <span className={styles.kpiValue}>
            {metrics?.rmse != null ? metrics.rmse : '—'}
          </span>
          <span className={styles.kpiSub}>Naive baseline RMSE: {metrics?.naive_rmse ?? '—'}</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} /> Method &amp; Granularity
          </span>
          <span className={styles.kpiValue} style={{ fontSize: 16 }}>
            {data?.granularity ? `${String(data.granularity).toUpperCase()} Forecast` : 'Untrained'}
          </span>
          <span className={styles.kpiSub}>{data?.method || 'Holt-Winters'}</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <AlertTriangle size={12} color="#ef4444" /> Deviations Flagged
          </span>
          <span className={styles.kpiValue}>{deviations.length}</span>
          <span className={styles.kpiSub}>|z| &ge; 2.2 unexpected traffic shifts</span>
        </div>
      </div>

      {data?.isFallback && data?.fallbackReason && (
        <div className={styles.noticeBanner} data-test="forecast-fallback-notice">
          <AlertTriangle size={14} color="#f59e0b" />
          <span>{data.fallbackReason}</span>
        </div>
      )}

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
              Traffic Forecasting — Holt-Winters Exponential Smoothing
            </div>
            <div className={styles.kpiSub}>
              {isTrained
                ? `${modelStatus.model_version} trained on ${modelStatus.sample_count} buckets.`
                : `Requires at least ${modelStatus?.min_required_samples ?? 14} hourly or daily buckets.`}
            </div>
          </div>

          <div className={styles.buttonRow}>
            <select
              value={granularity}
              onChange={e => setGranularity(e.target.value as 'auto' | 'hour' | 'day')}
              className={styles.filterSelect}
              aria-label="Forecast granularity"
            >
              <option value="auto">Auto Granularity</option>
              <option value="day">Daily</option>
              <option value="hour">Hourly</option>
            </select>
            <select
              value={horizon}
              onChange={e => setHorizon(Number(e.target.value))}
              className={styles.filterSelect}
              aria-label="Forecast horizon"
            >
              <option value={7}>Horizon: 7</option>
              <option value={14}>Horizon: 14</option>
              <option value={24}>Horizon: 24</option>
              <option value={30}>Horizon: 30</option>
            </select>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="forecast-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Forecasting...'
                  : isTrained
                    ? 'Update Forecast'
                    : 'Run Forecast'}
              </span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="forecast-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate MAE/RMSE'}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="forecast"
          title="Traffic Forecast & Deviations Explanation"
          compact
          data={{
            method: data?.method,
            isFallback: data?.isFallback,
            mae: data?.metrics?.mae,
            naiveMae: data?.metrics?.naive_mae,
            deviationCount: data?.deviations?.length ?? 0,
            deviations: (data?.deviations || []).slice(0, 6),
            forecast: (data?.forecast || []).slice(0, 7),
          }}
        />
      </div>

      {benchmark && (
        <div className={styles.card} data-test="forecast-eval-results">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Synthetic Weekly Seasonal Benchmark ({benchmark.holdout_points}-step holdout)
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            Holt-Winters MAE: <strong>{benchmark.mae}</strong> (Naive:{' '}
            <strong>{benchmark.naive_mae}</strong>) &bull; RMSE: <strong>{benchmark.rmse}</strong>{' '}
            (Naive: <strong>{benchmark.naive_rmse}</strong>)
          </div>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load traffic forecasting.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.card}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              Historical Activity, Forecast &amp; Uncertainty Intervals
            </div>
            <TrafficForecastChart historical={historical} forecast={forecast} />
          </div>

          <div className={styles.twoColGrid}>
            <div className={styles.card} data-test="forecast-table-card">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Predicted Future Buckets</div>
              {forecast.length === 0 ? (
                <div className={styles.kpiSub}>No forecast horizon generated yet.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Predicted</th>
                        <th>80% Interval</th>
                        <th>95% Interval</th>
                      </tr>
                    </thead>
                    <tbody>
                      {forecast.slice(0, 14).map(f => (
                        <tr key={f.timestamp}>
                          <td style={{ fontFamily: 'monospace' }}>
                            {f.timestamp.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td>
                            <strong>{f.predicted}</strong>
                          </td>
                          <td>
                            {f.lower_80} – {f.upper_80}
                          </td>
                          <td>
                            {f.lower_95} – {f.upper_95}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className={styles.card} data-test="forecast-deviations-card">
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                Unexpected Traffic Deviations ({deviations.length})
              </div>
              {deviations.length === 0 ? (
                <div className={styles.kpiSub}>
                  No significant traffic spikes or drops outside 2.2 sigma residual bounds.
                </div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Direction</th>
                        <th>Actual vs Expected</th>
                        <th>Z-Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deviations.map(d => (
                        <tr key={d.timestamp}>
                          <td style={{ fontFamily: 'monospace' }}>
                            {d.timestamp.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td>
                            <span
                              className={styles.badge}
                              style={{
                                background:
                                  d.direction === 'spike'
                                    ? 'rgba(239, 68, 68, 0.14)'
                                    : 'rgba(245, 158, 11, 0.14)',
                                color: d.direction === 'spike' ? '#ef4444' : '#f59e0b',
                              }}
                            >
                              {d.direction}
                            </span>
                          </td>
                          <td>
                            {d.actual} vs {d.expected}
                          </td>
                          <td>{d.z_score}</td>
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
