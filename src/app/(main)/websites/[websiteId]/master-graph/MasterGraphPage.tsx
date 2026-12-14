'use client';
import { Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useMasterGraphQuery } from '@/components/hooks';
import { Activity, GitBranch, Repeat, Users } from '@/components/icons';
import styles from '@/components/master-graph/MasterGraph.module.css';
import {
  type MasterGraphFilterState,
  MasterGraphFilters,
} from '@/components/master-graph/MasterGraphFilters';
import { MasterGraphInsightsCard } from '@/components/master-graph/MasterGraphInsightsCard';
import { MasterGraphView } from '@/components/master-graph/MasterGraphView';
import type { BehavioralInsight } from '@/lib/master-graph-insights';

const POLLING_INTERVAL_MS = 15000;

export function MasterGraphPage({ websiteId }: { websiteId: string }) {
  const [filters, setFilters] = useState<MasterGraphFilterState>({
    searchQuery: '',
    eventMode: 'all',
    sessionClassification: 'all',
    deviceFilter: '',
    browserFilter: '',
    entryPage: '',
    exitPage: '',
    minTransitionFrequency: 1,
    maxNodes: 40,
    simplifiedMode: false,
    showAnomalyOverlay: true,
  });

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedInsightNodeId, setSelectedInsightNodeId] = useState<string | null>(null);
  const [selectedInsightEdgeId, setSelectedInsightEdgeId] = useState<string | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useMasterGraphQuery(
    {
      websiteId,
      eventMode: filters.eventMode,
      sessionClassification: filters.sessionClassification,
      deviceFilter: filters.deviceFilter || undefined,
      browserFilter: filters.browserFilter || undefined,
      entryPage: filters.entryPage || undefined,
      exitPage: filters.exitPage || undefined,
      minTransitionFrequency: filters.minTransitionFrequency,
      maxNodes: filters.maxNodes,
      simplifiedMode: filters.simplifiedMode ? 'true' : 'false',
    },
    {
      refetchInterval: autoRefresh ? POLLING_INTERVAL_MS : false,
    },
  );

  const graph = data?.graph;
  const insights = data?.insights || [];
  const generatedAt = data?.generatedAt || null;

  const handleSelectInsight = (insight: BehavioralInsight) => {
    if (insight.relatedEdgeId) {
      setSelectedInsightEdgeId(insight.relatedEdgeId);
      setSelectedInsightNodeId(null);
    } else if (insight.relatedNodeId) {
      setSelectedInsightNodeId(insight.relatedNodeId);
      setSelectedInsightEdgeId(null);
    }
  };

  return (
    <Column gap="3" className={styles.pageContainer}>
      {/* Existing Umami Date Range & Website Filter Controls */}
      <WebsiteControls websiteId={websiteId} />

      {/* Master Graph Filter Bar, Search, Legend & Refresh Controls */}
      <MasterGraphFilters
        filters={filters}
        summary={graph?.summary}
        onChange={next => {
          setFilters(next);
          setSelectedInsightNodeId(null);
          setSelectedInsightEdgeId(null);
        }}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh(prev => !prev)}
        onManualRefresh={() => refetch()}
        isFetching={isFetching}
        lastUpdatedAt={generatedAt}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => setIsFullscreen(prev => !prev)}
      />

      {/* Aggregate Summary KPIs */}
      {graph && (
        <div className={styles.summaryGrid} data-test="master-graph-summary-kpis">
          <div className={styles.summaryBox}>
            <span className={styles.detailStatLabel}>
              <Users size={11} /> Sessions
            </span>
            <span className={styles.detailStatValue}>{graph.summary.totalSessions}</span>
          </div>
          <div className={styles.summaryBox}>
            <span className={styles.detailStatLabel}>
              <Activity size={11} /> Events
            </span>
            <span className={styles.detailStatValue}>{graph.summary.totalEvents}</span>
          </div>
          <div className={styles.summaryBox}>
            <span className={styles.detailStatLabel}>
              <GitBranch size={11} /> Transitions
            </span>
            <span className={styles.detailStatValue} style={{ color: '#38bdf8' }}>
              {graph.summary.totalTransitions}
            </span>
          </div>
          <div className={styles.summaryBox}>
            <span className={styles.detailStatLabel}>
              <Repeat size={11} /> Loop Patterns
            </span>
            <span
              className={styles.detailStatValue}
              style={{ color: graph.summary.loopPatternsCount > 0 ? '#f97316' : 'var(--zen-fg)' }}
            >
              {graph.summary.loopPatternsCount}
            </span>
          </div>
        </div>
      )}

      {/* Error / Loading / Interactive Graph */}
      {error ? (
        <div
          className={styles.graphWrapper}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'column',
            gap: 10,
            padding: 24,
            color: '#ef4444',
          }}
          data-test="master-graph-error"
        >
          <div style={{ fontWeight: 600 }}>Unable to load Master Navigation Graph</div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            {error instanceof Error ? error.message : 'An unexpected error occurred.'}
          </div>
          <button type="button" className={styles.actionButton} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : isLoading && !graph ? (
        <div
          className={styles.graphWrapper}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          data-test="master-graph-loading"
        >
          <Loading />
        </div>
      ) : graph ? (
        <>
          <MasterGraphView
            graph={graph}
            websiteId={websiteId}
            searchQuery={filters.searchQuery}
            showAnomalyOverlay={filters.showAnomalyOverlay ?? true}
            isFullscreen={isFullscreen}
            onExitFullscreen={() => setIsFullscreen(false)}
            externalSelectedNodeId={selectedInsightNodeId}
            externalSelectedEdgeId={selectedInsightEdgeId}
          />
          <MasterGraphInsightsCard insights={insights} onSelectInsight={handleSelectInsight} />
        </>
      ) : null}
    </Column>
  );
}
