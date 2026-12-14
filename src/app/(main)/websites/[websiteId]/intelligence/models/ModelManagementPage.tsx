'use client';

import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useApi, useDateRange } from '@/components/hooks';
import {
  AlertTriangle,
  BarChart,
  Check,
  Clock,
  Cpu,
  Play,
  RefreshCw,
} from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';

export function ModelManagementPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [busyModel, setBusyModel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evalOutput, setEvalOutput] = useState<Record<string, any> | null>(null);
  const [contamination, setContamination] = useState<number>(0.08);
  const [maxK, setMaxK] = useState<number>(6);
  const [smoothingAlpha, setSmoothingAlpha] = useState<number>(0.5);
  const [horizon, setHorizon] = useState<number>(14);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ['intelligence:models', { websiteId }],
    queryFn: () => get(`/websites/${websiteId}/ml/models`),
    enabled: Boolean(websiteId),
  });

  const getModelConfig = (modelType: string) => {
    if (modelType === 'anomaly_detection') return { contamination };
    if (modelType === 'clustering') return { minK: 2, maxK };
    if (modelType === 'navigation_prediction') return { smoothingAlpha, topK: 3 };
    if (modelType === 'traffic_forecasting') return { granularity: 'auto', horizon };
    return {};
  };

  const triggerAction = async (
    modelType: string,
    action: 'train' | 'retrain' | 'predict' | 'evaluate',
    background = false,
  ) => {
    setBusyModel(`${modelType}:${action}`);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res: any = await post(`/websites/${websiteId}/ml/models`, {
        modelType,
        action,
        background,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        config: getModelConfig(modelType),
      });
      if (background && res?.status === 'queued') {
        setMessage(`Queued background ${action} job for ${modelType}.`);
      } else if (action === 'evaluate' && res?.evaluation) {
        setEvalOutput({ modelType, ...res.evaluation });
        setMessage(`Completed held-out evaluation for ${modelType}.`);
      } else if (res?.modelStatus?.status === 'insufficient_data') {
        setErrorMsg(res.modelStatus.message || `Insufficient data for ${modelType}.`);
      } else if (res?.status === 'error' || res?.status === 'unavailable') {
        setErrorMsg(res.message || `Failed ${action} for ${modelType}.`);
      } else {
        setMessage(`Completed ${action} for ${modelType}.`);
      }
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Model action failed.');
    } finally {
      setBusyModel(null);
    }
  };

  const models: Array<Record<string, any>> = data?.models || [];
  const jobs: Array<Record<string, any>> = data?.jobs || [];
  const featureNames: string[] = models.find(m => Array.isArray(m.feature_names))?.feature_names || [];

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>Model Management Centre</div>
            <div className={styles.kpiSub}>
              Inspect CPU-only model artifacts, training sample sufficiency, version history,
              evaluation metrics, and hyperparameters.
            </div>
          </div>
          <button type="button" className={styles.actionBtn} onClick={() => refetch()}>
            <RefreshCw size={13} />
            <span>Refresh Status</span>
          </button>
        </div>

        {/* Configurable Hyperparameters Bar */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            paddingTop: 8,
            borderTop: '1px solid var(--zen-border)',
            fontSize: 12,
          }}
          data-test="model-config-controls"
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>IF Contamination:</span>
            <input
              type="number"
              min={0.01}
              max={0.45}
              step={0.01}
              value={contamination}
              onChange={e => setContamination(Number(e.target.value))}
              className={styles.filterSelect}
              style={{ width: 74 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>K-Means Max K:</span>
            <input
              type="number"
              min={2}
              max={10}
              value={maxK}
              onChange={e => setMaxK(Number(e.target.value))}
              className={styles.filterSelect}
              style={{ width: 64 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Markov Alpha:</span>
            <input
              type="number"
              min={0.1}
              max={5}
              step={0.1}
              value={smoothingAlpha}
              onChange={e => setSmoothingAlpha(Number(e.target.value))}
              className={styles.filterSelect}
              style={{ width: 68 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Forecast Horizon:</span>
            <input
              type="number"
              min={3}
              max={60}
              value={horizon}
              onChange={e => setHorizon(Number(e.target.value))}
              className={styles.filterSelect}
              style={{ width: 68 }}
            />
          </label>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="model_health"
          title="Model Evaluation, Limitations & Retraining Guidance"
          compact
          data={{
            trainedCount: (data?.models || []).filter((m: any) => m.status === 'trained').length,
            totalSamples: Math.max(0, ...(data?.models || []).map((m: any) => Number(m.sample_count || 0))),
            models: (data?.models || []).map((m: any) => ({
              model_type: m.model_type,
              status: m.status,
              version: m.model_version,
              sample_count: m.sample_count,
              is_preliminary: m.is_preliminary,
              evaluation_metrics: m.evaluation_metrics,
            })),
          }}
        />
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

      {evalOutput && (
        <div className={styles.card} data-test="model-mgmt-eval-output">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Latest Evaluation Output ({evalOutput.modelType})
          </div>
          <pre
            style={{
              margin: 0,
              fontSize: 11,
              overflowX: 'auto',
              background: 'var(--zen-surface-sunken)',
              padding: 10,
              borderRadius: 8,
            }}
          >
            {JSON.stringify(evalOutput, null, 2)}
          </pre>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load model registry status.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.twoColGrid} data-test="model-management-grid">
            {models.map(m => {
              const isTrained = m.status === 'trained';
              const badgeColor = !isTrained
                ? '#64748b'
                : m.is_preliminary
                  ? '#f59e0b'
                  : '#10b981';
              const evalMetrics = m.evaluation_metrics || m.training_summary || {};
              const history: Array<Record<string, any>> = m.history || [];

              return (
                <div key={m.model_type} className={styles.card} data-test={`model-card-${m.model_type}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <strong style={{ fontSize: 15 }}>{m.display_name}</strong>
                      <div className={styles.kpiSub}>{m.algorithm}</div>
                    </div>
                    <span
                      className={styles.badge}
                      style={{ background: `${badgeColor}20`, color: badgeColor }}
                    >
                      {isTrained ? (m.is_preliminary ? 'Preliminary' : 'Trained') : m.status || 'Untrained'}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)', lineHeight: 1.45 }}>
                    {m.description}
                  </div>

                  {(!isTrained || m.is_preliminary) && (
                    <div className={styles.noticeBanner} style={{ padding: '7px 10px' }}>
                      <AlertTriangle size={13} color="#f59e0b" style={{ flexShrink: 0 }} />
                      <span>
                        {m.preliminary_warning ||
                          `Requires at least ${m.min_required_samples} sessions (recommended ${m.recommended_min_samples}).`}
                      </span>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 6,
                      fontSize: 11,
                      background: 'var(--zen-surface-sunken)',
                      padding: 10,
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <strong>Version:</strong> {m.model_version || '—'}
                    </div>
                    <div>
                      <strong>Samples:</strong> {m.sample_count ?? 0} / {m.recommended_min_samples ?? '—'}
                    </div>
                    <div>
                      <strong>Train Latency:</strong>{' '}
                      {m.training_duration_ms != null ? `${m.training_duration_ms}ms` : '—'}
                    </div>
                    <div>
                      <strong>Inference Latency:</strong>{' '}
                      {m.inference_latency_ms != null ? `${m.inference_latency_ms}ms` : '—'}
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <Clock size={10} style={{ display: 'inline', marginRight: 4 }} />
                      <strong>Last Trained:</strong>{' '}
                      {m.trained_at ? new Date(m.trained_at).toLocaleString() : 'Never'}
                    </div>
                  </div>

                  {Object.keys(evalMetrics).length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {Object.entries(evalMetrics)
                        .filter(([, val]) => typeof val === 'number' || typeof val === 'string')
                        .slice(0, 5)
                        .map(([k, val]) => (
                          <span
                            key={k}
                            className={styles.badge}
                            style={{
                              background: 'var(--zen-surface-sunken)',
                              color: 'var(--zen-fg)',
                            }}
                          >
                            {k}: {String(val)}
                          </span>
                        ))}
                    </div>
                  )}

                  <div className={styles.kpiSub}>
                    <strong>Scope / Limitations:</strong> {m.limitations}
                  </div>

                  {history.length > 0 && (
                    <div style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
                      <strong>History ({history.length} run(s)):</strong> Latest{' '}
                      {history[0].model_version} on {history[0].sample_count} samples (
                      {history[0].training_duration_ms}ms)
                    </div>
                  )}

                  <div className={styles.buttonRow}>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${styles.primaryBtn}`}
                      disabled={busyModel !== null}
                      onClick={() => triggerAction(m.model_type, isTrained ? 'retrain' : 'train', false)}
                      data-test={`retrain-${m.model_type}`}
                    >
                      <Cpu size={12} />
                      <span>
                        {busyModel === `${m.model_type}:train` ||
                        busyModel === `${m.model_type}:retrain`
                          ? 'Training...'
                          : isTrained
                            ? 'Retrain Now'
                            : 'Train Now'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      disabled={busyModel !== null}
                      onClick={() => triggerAction(m.model_type, isTrained ? 'retrain' : 'train', true)}
                    >
                      <Play size={12} />
                      <span>Background</span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      disabled={busyModel !== null}
                      onClick={() => triggerAction(m.model_type, 'evaluate', false)}
                      data-test={`evaluate-${m.model_type}`}
                    >
                      <BarChart size={12} />
                      <span>Evaluate</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {featureNames.length > 0 && (
            <div className={styles.card} data-test="model-feature-schema-card">
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                Shared Feature Schema (v1.0.0 — {featureNames.length} Behavioral Features)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {featureNames.map(fn => (
                  <span
                    key={fn}
                    className={styles.badge}
                    style={{
                      background: 'var(--zen-surface-sunken)',
                      color: 'var(--zen-fg)',
                      fontFamily: 'monospace',
                    }}
                  >
                    {fn}
                  </span>
                ))}
              </div>
            </div>
          )}

          {jobs.length > 0 && (
            <div className={styles.card} data-test="model-jobs-table">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Recent Background Training &amp; Scoring Jobs</div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Action</th>
                      <th>Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.slice(0, 10).map(j => (
                      <tr key={j.id}>
                        <td>{j.modelType}</td>
                        <td>{j.action}</td>
                        <td>{j.status}</td>
                        <td>{new Date(j.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </Column>
  );
}
