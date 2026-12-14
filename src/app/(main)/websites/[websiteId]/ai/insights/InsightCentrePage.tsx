'use client';

import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import Link from '@/components/common/Link';
import { useApi, useDateRange } from '@/components/hooks';
import { Bookmark, Check, ExternalLink, RefreshCw, ShieldAlert, Sparkles, X } from '@/components/icons';
import { ExplainWithAiPanel } from '@/components/intelligence/ExplainWithAiPanel';
import styles from '@/components/intelligence/Intelligence.module.css';

interface InsightItem {
  findingKey: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  confidence: 'high' | 'moderate' | 'preliminary';
  confidenceDefinition: string;
  measuredFacts: string;
  modelPredictions: string;
  interpretation: string;
  relatedEngines: string[];
  affectedPages: string[];
  affectedSessions: string[];
  recommendedActions: string[];
  period: { start: string; end: string };
  analyticsLink: string;
  status: 'active' | 'dismissed' | 'bookmarked';
}

export function InsightCentrePage({ websiteId }: { websiteId: string }) {
  const { get, post, useQuery } = useApi();
  const { dateRange } = useDateRange();
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'bookmarked' | 'dismissed'>('active');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<{ insights: InsightItem[] }>({
    queryKey: ['ai:insights', { websiteId, start: +dateRange.startDate, end: +dateRange.endDate }],
    queryFn: () =>
      get(`/websites/${websiteId}/ai/insights`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
      }),
    enabled: Boolean(websiteId),
  });

  const handleStateChange = async (
    findingKey: string,
    action: 'bookmark' | 'dismiss' | 'restore',
  ) => {
    setBusyKey(findingKey);
    try {
      await post(`/websites/${websiteId}/ai/insights`, { findingKey, action });
      await refetch();
    } finally {
      setBusyKey(null);
    }
  };

  const allInsights = data?.insights || [];
  const filtered = allInsights.filter(item => {
    if (statusFilter === 'active' && item.status === 'dismissed') return false;
    if (statusFilter === 'bookmarked' && item.status !== 'bookmarked') return false;
    if (statusFilter === 'dismissed' && item.status !== 'dismissed') return false;
    if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
    return true;
  });

  return (
    <Column gap="3" className={styles.pageContainer}>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              AI Insight Centre
            </div>
            <div className={styles.kpiSub}>
              Deduplicated findings separating <strong>Measured Facts</strong>,{' '}
              <strong>ML Model Predictions</strong>, and{' '}
              <strong>AI / Analytical Interpretation</strong>.
            </div>
          </div>

          <div className={styles.buttonRow}>
            <select
              className={styles.selectInput}
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              aria-label="Filter insight status"
              data-test="insight-status-filter"
            >
              <option value="active">Active &amp; Bookmarked</option>
              <option value="bookmarked">Bookmarked Only</option>
              <option value="dismissed">Dismissed Only</option>
              <option value="all">All Findings</option>
            </select>
            <select
              className={styles.selectInput}
              value={severityFilter}
              onChange={e => setSeverityFilter(e.target.value as any)}
              aria-label="Filter insight severity"
              data-test="insight-severity-filter"
            >
              <option value="all">All Severities</option>
              <option value="high">High Severity</option>
              <option value="medium">Medium Severity</option>
              <option value="low">Low / Advisory</option>
            </select>
            <button type="button" className={styles.actionBtn} onClick={() => refetch()} title="Refresh">
              <RefreshCw size={13} />
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          Unable to load insights feed.
        </div>
      ) : isLoading ? (
        <div className={styles.card} style={{ alignItems: 'center', padding: 36 }}>
          <Loading />
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.card} data-test="insight-centre-empty">
          <div className={styles.kpiSub}>
            No insights match your current filters. Adjust filters or refresh ML models on AI
            Intelligence Overview.
          </div>
        </div>
      ) : (
        <Column gap="3" data-test="insight-centre-list">
          {filtered.map(item => {
            const sevColor =
              item.severity === 'high'
                ? '#ef4444'
                : item.severity === 'medium'
                  ? '#f59e0b'
                  : '#2563eb';
            return (
              <div
                key={item.findingKey}
                className={styles.card}
                style={{ borderLeft: `4px solid ${sevColor}` }}
                data-test={`insight-card-${item.findingKey}`}
              >
                <div className={styles.toolbar}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{item.title}</strong>
                      <span
                        className={styles.badge}
                        style={{ background: `${sevColor}18`, color: sevColor }}
                      >
                        <ShieldAlert size={11} /> Severity: {item.severity.toUpperCase()}
                      </span>
                      <span
                        className={styles.badge}
                        title={item.confidenceDefinition}
                        style={{ background: 'var(--zen-surface-sunken)', color: 'var(--zen-fg)' }}
                      >
                        Confidence: {item.confidence}
                      </span>
                      {item.status === 'bookmarked' && (
                        <span
                          className={styles.badge}
                          style={{ background: '#dbeafe', color: '#1d4ed8' }}
                        >
                          Bookmarked
                        </span>
                      )}
                    </div>
                    <div className={styles.kpiSub}>
                      Engines: {item.relatedEngines.join(' · ')} &bull; Period:{' '}
                      {item.period.start.slice(0, 10)} to {item.period.end.slice(0, 10)}
                    </div>
                  </div>

                  <div className={styles.buttonRow}>
                    {item.status !== 'bookmarked' ? (
                      <button
                        type="button"
                        className={styles.actionBtn}
                        disabled={busyKey === item.findingKey}
                        onClick={() => handleStateChange(item.findingKey, 'bookmark')}
                        data-test={`bookmark-${item.findingKey}`}
                      >
                        <Bookmark size={12} /> Bookmark
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.actionBtn}
                        disabled={busyKey === item.findingKey}
                        onClick={() => handleStateChange(item.findingKey, 'restore')}
                      >
                        <Check size={12} /> Unbookmark
                      </button>
                    )}
                    {item.status !== 'dismissed' ? (
                      <button
                        type="button"
                        className={styles.actionBtn}
                        disabled={busyKey === item.findingKey}
                        onClick={() => handleStateChange(item.findingKey, 'dismiss')}
                        data-test={`dismiss-${item.findingKey}`}
                      >
                        <X size={12} /> Dismiss
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.actionBtn}
                        disabled={busyKey === item.findingKey}
                        onClick={() => handleStateChange(item.findingKey, 'restore')}
                      >
                        Restore
                      </button>
                    )}
                    <Link href={item.analyticsLink} className={styles.actionBtn}>
                      Open Details <ExternalLink size={11} />
                    </Link>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 10,
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>Measured Facts</div>
                    <div>{item.measuredFacts}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>ML Model Predictions</div>
                    <div>{item.modelPredictions}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'var(--zen-surface-sunken)' }}>
                    <div className={styles.kpiLabel}>AI / Analytical Interpretation</div>
                    <div>{item.interpretation}</div>
                  </div>
                </div>

                <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
                  <strong>Recommended Actions:</strong> {item.recommendedActions.join(' · ')}{' '}
                  {item.affectedPages.length > 0 && `| Pages: ${item.affectedPages.join(', ')}`}
                  {item.affectedSessions.length > 0 && (
                    <span>
                      {' '}
                      | Sessions:{' '}
                      {item.affectedSessions.slice(0, 3).map(sid => (
                        <Link
                          key={sid}
                          href={`/websites/${websiteId}/user-journey?session=${sid}`}
                          style={{ marginRight: 6 }}
                        >
                          {sid.slice(0, 8)}
                        </Link>
                      ))}
                    </span>
                  )}
                </div>

                <ExplainWithAiPanel
                  websiteId={websiteId}
                  contextType={
                    item.findingKey.includes('friction')
                      ? 'friction'
                      : item.findingKey.includes('nav')
                        ? 'navigation'
                        : item.findingKey.includes('cluster')
                          ? 'cluster'
                          : item.findingKey.includes('conversion')
                            ? 'conversion'
                            : item.findingKey.includes('forecast')
                              ? 'forecast'
                              : 'anomaly'
                  }
                  title={item.title}
                  compact
                  data={{
                    measuredFacts: item.measuredFacts,
                    modelPredictions: item.modelPredictions,
                    affectedPages: item.affectedPages,
                  }}
                />
              </div>
            );
          })}
        </Column>
      )}
    </Column>
  );
}
