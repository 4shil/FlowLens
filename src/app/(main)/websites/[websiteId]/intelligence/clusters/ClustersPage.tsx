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
  Layers,
  Play,
  RefreshCw,
} from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import {
  CLUSTER_COLORS,
  PcaClusterScatter,
  type PcaClusterPoint,
} from '@/components/intelligence/PcaClusterScatter';

interface ClusterProfile {
  cluster_id: number;
  label: string;
  description: string;
  size: number;
  share_pct: number;
  pca_centroid?: { x: number; y: number };
  centroid_features: Record<string, number>;
  distinguishing_traits: Array<{
    feature: string;
    cluster_mean: number;
    overall_mean: number;
    z_score: number;
    direction: string;
  }>;
  representative_sessions: Array<{
    session_id: string;
    distance: number;
    pca_x: number;
    pca_y: number;
  }>;
}

export function ClustersPage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [benchmark, setBenchmark] = useState<Record<string, any> | null>(null);

  const { data, isLoading, error, refetch } = useQuery<any>({
    queryKey: ['intelligence:clusters', { websiteId, start: +dateRange.startDate, end: +dateRange.endDate }],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/clusters`, {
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
      const res: any = await post(`/websites/${websiteId}/ml/clusters`, {
        action,
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      });
      if (action === 'evaluate' && res?.evaluation) {
        setBenchmark(res.evaluation);
        setMessage('Synthetic K-Means clustering evaluation completed.');
      } else if (action === 'train' || action === 'retrain') {
        const ms = res?.modelStatus;
        if (ms?.status === 'insufficient_data') {
          setErrorMsg(ms.message || 'Insufficient sessions for K-Means clustering.');
        } else if (ms?.status === 'error' || ms?.status === 'unavailable') {
          setErrorMsg(ms.message || 'Clustering runtime error.');
        } else {
          setMessage(
            `Discovered ${ms?.cluster_count ?? 0} behavioral clusters (${ms?.model_version || 'kmeans'}) across ${ms?.sample_count ?? 0} sessions.`,
          );
        }
      } else if (action === 'predict') {
        if (res?.status !== 'ok') {
          setErrorMsg(res?.message || 'Train clustering before assigning sessions.');
        } else {
          setMessage(`Assigned ${res?.assignments?.length ?? 0} sessions to behavioral clusters.`);
        }
      }
      await refetch();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clustering action failed.');
    } finally {
      setActionLoading(null);
    }
  };

  const modelStatus = data?.modelStatus;
  const profiles: ClusterProfile[] = data?.clusterProfiles || [];
  const points: PcaClusterPoint[] = data?.points || [];
  const metrics = data?.metrics || modelStatus?.evaluation_metrics || {};
  const trends: Array<{ date: string; total: number; clusters: Record<string, number> }> =
    data?.behavioralTrends || [];
  const isTrained = modelStatus?.status === 'trained';

  const filteredPoints =
    selectedClusterId == null
      ? points
      : points.filter(p => p.cluster_id === selectedClusterId);

  const variancePct = Array.isArray(data?.pcaExplainedVariance) && data.pcaExplainedVariance.length >= 2
    ? ((data.pcaExplainedVariance[0] + data.pcaExplainedVariance[1]) * 100).toFixed(1)
    : Array.isArray(metrics?.pca_explained_variance) && metrics.pca_explained_variance.length >= 2
      ? ((metrics.pca_explained_variance[0] + metrics.pca_explained_variance[1]) * 100).toFixed(1)
      : '—';

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.kpiGrid} data-test="clusters-kpis">
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Layers size={12} /> Clusters (k)
          </span>
          <span className={styles.kpiValue}>{profiles.length || '—'}</span>
          <span className={styles.kpiSub}>Selected by Silhouette Score</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Activity size={12} /> Silhouette Score
          </span>
          <span className={styles.kpiValue}>
            {metrics?.silhouette_score != null ? Number(metrics.silhouette_score).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>Higher implies tighter separation</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <Cpu size={12} /> Stability (ARI)
          </span>
          <span className={styles.kpiValue}>
            {metrics?.stability_ari != null ? Number(metrics.stability_ari).toFixed(3) : '—'}
          </span>
          <span className={styles.kpiSub}>Bootstrap Adjusted Rand Index</span>
        </div>
        <div className={styles.card}>
          <span className={styles.kpiLabel}>
            <BarChart size={12} /> 2D PCA Variance
          </span>
          <span className={styles.kpiValue}>{variancePct === '—' ? '—' : `${variancePct}%`}</span>
          <span className={styles.kpiSub}>Variance captured in PC1 + PC2</span>
        </div>
      </div>

      {message && (
        <div className={`${styles.noticeBanner} ${styles.successBanner}`} data-test="clusters-success">
          <Check size={14} color="#22c55e" />
          <span>{message}</span>
        </div>
      )}
      {errorMsg && (
        <div className={styles.noticeBanner} data-test="clusters-error">
          <AlertTriangle size={14} color="#f59e0b" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              Behavioural Segmentation — K-Means + PCA
            </div>
            <div className={styles.kpiSub}>
              Automatically segments sessions across 15 behavioral features.{' '}
              {isTrained
                ? `Model ${modelStatus.model_version} trained on ${modelStatus.sample_count} sessions.`
                : `Requires at least ${modelStatus?.min_required_samples ?? 20} sessions.`}
            </div>
          </div>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.primaryBtn}`}
              disabled={actionLoading !== null}
              onClick={() => runAction(isTrained ? 'retrain' : 'train')}
              data-test="clusters-train-btn"
            >
              <Cpu size={13} />
              <span>
                {actionLoading === 'train' || actionLoading === 'retrain'
                  ? 'Clustering...'
                  : isTrained
                    ? 'Retrain Clusters'
                    : 'Discover Clusters'}
              </span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null || !isTrained}
              onClick={() => runAction('predict')}
              data-test="clusters-predict-btn"
            >
              <Play size={13} />
              <span>{actionLoading === 'predict' ? 'Assigning...' : 'Assign Sessions'}</span>
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              disabled={actionLoading !== null}
              onClick={() => runAction('evaluate')}
              data-test="clusters-eval-btn"
            >
              <BarChart size={13} />
              <span>{actionLoading === 'evaluate' ? 'Evaluating...' : 'Evaluate Stability'}</span>
            </button>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
        <ExplainWithAiPanel
          websiteId={websiteId}
          contextType="cluster"
          title="Behavioural Segments & PCA Explanation"
          compact
          data={{
            silhouetteScore: metrics?.silhouette_score,
            stabilityAri: metrics?.stability_ari,
            profiles: profiles.slice(0, 6),
            selectedCluster: profiles.find(p => p.cluster_id === selectedClusterId) || null,
          }}
        />
      </div>

      {benchmark && (
        <div className={styles.card} data-test="clusters-eval-results">
          <div style={{ fontWeight: 600, fontSize: 13 }}>
            Synthetic Benchmark Evaluation (k={benchmark.selected_k}, n={benchmark.sample_count})
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            Silhouette: <strong>{benchmark.silhouette_score}</strong> &bull; Stability (ARI):{' '}
            <strong>{benchmark.stability_ari}</strong>
          </div>
        </div>
      )}

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load behavioral clusters.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 32 }}>
          <Loading />
        </div>
      ) : (
        <>
          <div className={styles.splitGrid}>
            <div className={styles.card}>
              <div className={styles.toolbar}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Interactive 2D PCA Cluster Map</div>
                {selectedClusterId != null && (
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => setSelectedClusterId(null)}
                  >
                    Clear Cluster Filter
                  </button>
                )}
              </div>
              <PcaClusterScatter
                points={points}
                profiles={profiles}
                explainedVariance={
                  data?.pcaExplainedVariance || metrics?.pca_explained_variance || []
                }
                selectedClusterId={selectedClusterId}
                onSelectCluster={setSelectedClusterId}
                websiteId={websiteId}
              />
            </div>

            <div className={styles.card}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Cluster Distribution &amp; Silhouette Curve</div>
              {profiles.length === 0 ? (
                <div className={styles.kpiSub}>No cluster profiles discovered yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {profiles.map((prof, idx) => {
                    const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
                    const active = selectedClusterId === prof.cluster_id;
                    return (
                      <button
                        key={prof.cluster_id}
                        type="button"
                        onClick={() =>
                          setSelectedClusterId(active ? null : prof.cluster_id)
                        }
                        style={{
                          textAlign: 'left',
                          background: active ? 'var(--zen-surface-sunken)' : 'transparent',
                          border: `1px solid ${active ? color : 'var(--fl-border-subtle, var(--zen-border))'}`,
                          borderRadius: 8,
                          padding: '8px 10px',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                          <span style={{ fontWeight: 600, color: 'var(--zen-fg)' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: color,
                                marginRight: 6,
                              }}
                            />
                            {prof.label}
                          </span>
                          <span style={{ color: 'var(--zen-fg-muted)', fontWeight: 600 }}>
                            {prof.size} ({prof.share_pct}%)
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: 5,
                            height: 6,
                            borderRadius: 999,
                            background: 'var(--zen-surface-sunken)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.max(4, prof.share_pct)}%`,
                              height: '100%',
                              background: color,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {Array.isArray(metrics?.silhouette_curve) && metrics.silhouette_curve.length > 0 && (
                <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--zen-border)' }}>
                  <div className={styles.kpiLabel} style={{ marginBottom: 6 }}>
                    K Selection Curve (Silhouette)
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {metrics.silhouette_curve.map((pt: any) => (
                      <span
                        key={pt.k}
                        className={styles.badge}
                        style={{
                          background:
                            pt.k === metrics.k ? 'rgba(37, 99, 235, 0.14)' : 'var(--zen-surface-sunken)',
                          color: pt.k === metrics.k ? 'var(--zen-primary)' : 'var(--zen-fg-muted)',
                        }}
                      >
                        k={pt.k}: {pt.silhouette_score}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {profiles.length > 0 && (
            <div className={styles.threeColGrid} data-test="cluster-profiles-grid">
              {profiles.map((prof, idx) => {
                const color = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
                return (
                  <div
                    key={prof.cluster_id}
                    className={styles.card}
                    style={{ borderTop: `3px solid ${color}` }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14 }}>{prof.label}</strong>
                      <span className={styles.badge} style={{ background: `${color}20`, color }}>
                        {prof.size} sessions ({prof.share_pct}%)
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)', lineHeight: 1.45 }}>
                      {prof.description}
                    </div>
                    {prof.distinguishing_traits?.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div className={styles.kpiLabel}>Distinguishing Characteristics</div>
                        {prof.distinguishing_traits.slice(0, 3).map(tr => (
                          <div key={tr.feature} style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
                            <strong>{tr.feature.replace(/_/g, ' ')}:</strong>{' '}
                            {tr.cluster_mean.toFixed(2)} ({tr.direction} vs {tr.overall_mean.toFixed(2)},{' '}
                            z={tr.z_score})
                          </div>
                        ))}
                      </div>
                    )}
                    {prof.representative_sessions?.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {prof.representative_sessions.slice(0, 3).map(rep => (
                          <Link
                            key={rep.session_id}
                            href={`/websites/${websiteId}/user-journey?session=${rep.session_id}`}
                            className={styles.badge}
                            style={{
                              background: 'var(--zen-surface-sunken)',
                              color: 'var(--zen-fg)',
                              textDecoration: 'none',
                            }}
                          >
                            {rep.session_id.slice(0, 8)} <ExternalLink size={10} />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {trends.length > 0 && (
            <div className={styles.card} data-test="cluster-trends-card">
              <div style={{ fontWeight: 600, fontSize: 14 }}>Behavioral Cluster Trends by Day</div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Total Sessions</th>
                      <th>Cluster Breakdown</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trends.slice(-14).map(row => (
                      <tr key={row.date}>
                        <td style={{ fontFamily: 'monospace' }}>{row.date}</td>
                        <td>{row.total}</td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {Object.entries(row.clusters).map(([label, cnt]) => (
                              <span
                                key={label}
                                className={styles.badge}
                                style={{
                                  background: 'var(--zen-surface-sunken)',
                                  color: 'var(--zen-fg-muted)',
                                }}
                              >
                                {label}: {cnt}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className={styles.card} data-test="cluster-sessions-table">
            <div className={styles.toolbar}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                Explore Cluster Sessions ({filteredPoints.length})
              </div>
              <select
                className={styles.filterSelect}
                value={selectedClusterId == null ? '' : String(selectedClusterId)}
                onChange={e =>
                  setSelectedClusterId(e.target.value === '' ? null : Number(e.target.value))
                }
                aria-label="Filter sessions by cluster"
              >
                <option value="">All Clusters</option>
                {profiles.map(p => (
                  <option key={p.cluster_id} value={p.cluster_id}>
                    {p.label} ({p.size})
                  </option>
                ))}
              </select>
            </div>

            {filteredPoints.length === 0 ? (
              <div className={styles.kpiSub}>No clustered sessions available yet.</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Session</th>
                      <th>Cluster</th>
                      <th>PCA (x, y)</th>
                      <th>Pages</th>
                      <th>Loops</th>
                      <th>Events/min</th>
                      <th>Journey</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPoints.slice(0, 60).map(pt => (
                      <tr key={pt.session_id}>
                        <td style={{ fontFamily: 'monospace' }}>{pt.session_id.slice(0, 10)}...</td>
                        <td>{pt.cluster_label}</td>
                        <td style={{ fontFamily: 'monospace' }}>
                          ({pt.pca_x.toFixed(2)}, {pt.pca_y.toFixed(2)})
                        </td>
                        <td>{pt.features?.total_page_visits ?? '—'}</td>
                        <td>{pt.features?.navigation_loop_count ?? '—'}</td>
                        <td>{pt.features?.events_per_minute?.toFixed(1) ?? '—'}</td>
                        <td>
                          <Link
                            href={`/websites/${websiteId}/user-journey?session=${pt.session_id}`}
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
