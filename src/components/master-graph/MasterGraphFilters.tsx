import type React from 'react';
import { Maximize2, Minimize2, RefreshCw, Search, ShieldAlert, Sparkles } from '@/components/icons';
import type { MasterGraphSummary } from '@/lib/master-graph-engine';
import styles from './MasterGraph.module.css';

export interface MasterGraphFilterState {
  searchQuery: string;
  eventMode: 'all' | 'pageviews' | 'events';
  sessionClassification: 'all' | 'normal' | 'unusual';
  deviceFilter: string;
  browserFilter: string;
  entryPage: string;
  exitPage: string;
  minTransitionFrequency: number;
  maxNodes: number;
  simplifiedMode: boolean;
  showAnomalyOverlay?: boolean;
}

export interface MasterGraphFiltersProps {
  filters: MasterGraphFilterState;
  summary?: MasterGraphSummary;
  onChange: (next: MasterGraphFilterState) => void;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onManualRefresh: () => void;
  isFetching?: boolean;
  lastUpdatedAt?: string | null;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const MasterGraphFilters: React.FC<MasterGraphFiltersProps> = ({
  filters,
  summary,
  onChange,
  autoRefresh,
  onToggleAutoRefresh,
  onManualRefresh,
  isFetching = false,
  lastUpdatedAt,
  isFullscreen = false,
  onToggleFullscreen,
}) => {
  const update = (patch: Partial<MasterGraphFilterState>) => {
    onChange({ ...filters, ...patch });
  };

  const formattedUpdated = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString()
    : 'Not synced yet';

  return (
    <div className={styles.controlsCard} data-test="master-graph-filters">
      <div className={styles.filterRow}>
        {/* Node Search */}
        <div className={styles.filterGroup} style={{ flex: '1 1 200px' }}>
          <label className={styles.filterLabel} htmlFor="mg-search">
            Search Nodes
          </label>
          <div className={styles.searchWrap}>
            <Search size={13} color="var(--zen-fg-muted)" />
            <input
              id="mg-search"
              type="text"
              className={styles.searchField}
              placeholder="Filter page URL or event..."
              value={filters.searchQuery}
              onChange={e => update({ searchQuery: e.target.value })}
            />
          </div>
        </div>

        {/* Event Mode */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-event-mode">
            Event Types
          </label>
          <select
            id="mg-event-mode"
            className={styles.filterSelect}
            value={filters.eventMode}
            onChange={e =>
              update({ eventMode: e.target.value as MasterGraphFilterState['eventMode'] })
            }
          >
            <option value="all">Pageviews &amp; Events</option>
            <option value="pageviews">Pageviews Only</option>
            <option value="events">Custom Events Only</option>
          </select>
        </div>

        {/* Session Classification Filter */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-session-class">
            Session Type
          </label>
          <select
            id="mg-session-class"
            className={styles.filterSelect}
            value={filters.sessionClassification}
            onChange={e =>
              update({
                sessionClassification: e.target
                  .value as MasterGraphFilterState['sessionClassification'],
              })
            }
          >
            <option value="all">All Sessions</option>
            <option value="normal">Normal Sessions</option>
            <option value="unusual">Unusual Sessions</option>
          </select>
        </div>

        {/* Device Type */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-device">
            Device
          </label>
          <select
            id="mg-device"
            className={styles.filterSelect}
            value={filters.deviceFilter}
            onChange={e => update({ deviceFilter: e.target.value })}
          >
            <option value="">All Devices</option>
            {(summary?.availableDevices || []).map(dev => (
              <option key={dev} value={dev}>
                {dev}
              </option>
            ))}
          </select>
        </div>

        {/* Browser */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-browser">
            Browser
          </label>
          <select
            id="mg-browser"
            className={styles.filterSelect}
            value={filters.browserFilter}
            onChange={e => update({ browserFilter: e.target.value })}
          >
            <option value="">All Browsers</option>
            {(summary?.availableBrowsers || []).map(br => (
              <option key={br} value={br}>
                {br}
              </option>
            ))}
          </select>
        </div>

        {/* Entry Page */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-entry">
            Entry Page
          </label>
          <select
            id="mg-entry"
            className={styles.filterSelect}
            value={filters.entryPage}
            onChange={e => update({ entryPage: e.target.value })}
          >
            <option value="">Any Entry</option>
            {(summary?.availableEntryPages || []).map(page => (
              <option key={page} value={page}>
                {page}
              </option>
            ))}
          </select>
        </div>

        {/* Last Observed Page */}
        <div className={styles.filterGroup}>
          <label className={styles.filterLabel} htmlFor="mg-exit">
            Last Observed Page
          </label>
          <select
            id="mg-exit"
            className={styles.filterSelect}
            value={filters.exitPage}
            onChange={e => update({ exitPage: e.target.value })}
          >
            <option value="">Any Exit</option>
            {(summary?.availableExitPages || []).map(page => (
              <option key={page} value={page}>
                {page}
              </option>
            ))}
          </select>
        </div>

        {/* Minimum Transition Frequency */}
        <div className={styles.filterGroup} style={{ minWidth: 110 }}>
          <label className={styles.filterLabel} htmlFor="mg-min-freq">
            Min Transitions
          </label>
          <select
            id="mg-min-freq"
            className={styles.filterSelect}
            value={filters.minTransitionFrequency}
            onChange={e => update({ minTransitionFrequency: Number(e.target.value) })}
          >
            <option value={1}>1+ (All)</option>
            <option value={2}>2+</option>
            <option value={3}>3+</option>
            <option value={5}>5+</option>
            <option value={10}>10+</option>
          </select>
        </div>

        {/* Max Displayed Nodes */}
        <div className={styles.filterGroup} style={{ minWidth: 100 }}>
          <label className={styles.filterLabel} htmlFor="mg-max-nodes">
            Max Nodes
          </label>
          <select
            id="mg-max-nodes"
            className={styles.filterSelect}
            value={filters.maxNodes}
            onChange={e => update({ maxNodes: Number(e.target.value) })}
          >
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={40}>40</option>
            <option value={60}>60</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Color Legend + Update / Simplified / Fullscreen Actions */}
      <div className={styles.statusBar}>
        <div className={styles.legendList} aria-label="Graph color legend">
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#22c55e' }} /> Entry Point
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#38bdf8' }} /> Regular Page
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#f97316' }} /> High Exit Rate
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#a855f7' }} /> Custom Event
          </span>
          <span className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: '#ef4444' }} /> Error
          </span>
        </div>

        <div className={styles.actionRow}>
          <span style={{ fontSize: 11 }} data-test="master-graph-last-updated">
            Last updated: {formattedUpdated}
          </span>

          <button
            type="button"
            className={`${styles.actionButton} ${(filters.showAnomalyOverlay ?? true) ? styles.actionButtonActive : ''}`}
            onClick={() => update({ showAnomalyOverlay: !(filters.showAnomalyOverlay ?? true) })}
            title="Toggle ML unusual session and edge overlay"
            data-test="master-graph-anomaly-overlay-toggle"
          >
            <ShieldAlert size={12} />
            <span>
              Anomaly Overlay: {(filters.showAnomalyOverlay ?? true) ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            className={`${styles.actionButton} ${filters.simplifiedMode ? styles.actionButtonActive : ''}`}
            onClick={() => update({ simplifiedMode: !filters.simplifiedMode })}
            title="Toggle simplified view for large graphs (prunes low-frequency long tail)"
          >
            <Sparkles size={12} />
            <span>{filters.simplifiedMode ? 'Simplified: On' : 'Simplified View'}</span>
          </button>

          <button
            type="button"
            className={`${styles.actionButton} ${autoRefresh ? styles.actionButtonActive : ''}`}
            onClick={onToggleAutoRefresh}
            title="Toggle automatic polling every 15 seconds"
            data-test="master-graph-autorefresh-toggle"
          >
            <span>Auto-refresh: {autoRefresh ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            className={styles.actionButton}
            onClick={onManualRefresh}
            disabled={isFetching}
            title="Refresh navigation graph"
            data-test="master-graph-refresh-btn"
          >
            <RefreshCw size={12} className={isFetching ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              className={styles.actionButton}
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen graph mode'}
              data-test="master-graph-fullscreen-btn"
            >
              {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
