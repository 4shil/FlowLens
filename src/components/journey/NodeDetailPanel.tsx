import type React from 'react';
import { useMemo } from 'react';
import { Calendar, Clock, Eye, FileText, Globe, Repeat, Shield, X, Zap } from '@/components/icons';
import type { JourneyNodeData } from '@/lib/journey-engine';
import styles from './NodeDetailPanel.module.css';

export interface NodeDetailPanelProps {
  nodeData: JourneyNodeData | null;
  onClose: () => void;
}

export const NodeDetailPanel: React.FC<NodeDetailPanelProps> = ({ nodeData, onClose }) => {
  const urlQuery = nodeData?.urlQuery;

  // Parse query params safely
  const queryParams = useMemo(() => {
    if (!urlQuery) return [];
    try {
      const clean = urlQuery.startsWith('?') ? urlQuery.slice(1) : urlQuery;
      const params = new URLSearchParams(clean);
      const items: Array<{ key: string; value: string; isRedacted: boolean }> = [];
      params.forEach((value, key) => {
        items.push({
          key,
          value,
          isRedacted: value === '[REDACTED]',
        });
      });
      return items;
    } catch {
      return [];
    }
  }, [urlQuery]);

  if (!nodeData) return null;

  const {
    step,
    label,
    urlPath,
    eventName,
    eventType,
    colorRole,
    colorHex,
    createdAt,
    formattedTime,
    durationText,
    isEntry,
    isExit,
    isRepeated,
    isLoop,
    visitId,
    hostname,
  } = nodeData;

  const roleText =
    colorRole === 'entry'
      ? 'Entry Point'
      : colorRole === 'exit'
        ? 'Last Activity'
        : colorRole === 'repeated'
          ? 'Revisited Page'
          : colorRole === 'error'
            ? 'Error Event'
            : colorRole === 'event'
              ? 'Custom Event'
              : 'Page View';

  return (
    <div className={styles.panel} data-test="node-detail-panel" data-testid="node-detail-panel">
      <div className={styles.panelHeader}>
        <div className={styles.titleArea}>
          <span className={styles.stepBadge}>Step #{step}</span>
          <span
            className={styles.roleBadge}
            style={{
              backgroundColor: `${colorHex}22`,
              color: colorHex,
              border: `1px solid ${colorHex}55`,
            }}
          >
            {roleText}
          </span>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close detail panel"
        >
          <X size={15} />
        </button>
      </div>

      <div className={styles.panelBody}>
        {/* Event Type / Name */}
        <div className={styles.field}>
          <span className={styles.fieldLabel}>
            {eventType === 'event' ? <Zap size={12} /> : <Eye size={12} />}
            {eventType === 'event' ? 'Event Name' : 'Target URL'}
          </span>
          <div className={styles.fieldValue}>
            {eventType === 'event' && eventName ? eventName : urlPath || label}
          </div>
        </div>

        {/* Full URL Path */}
        <div className={styles.field}>
          <span className={styles.fieldLabel}>
            <FileText size={12} /> Normalized Path
          </span>
          <div className={styles.fieldValue}>{urlPath}</div>
        </div>

        {/* Query Parameters (Sanitized) */}
        {queryParams.length > 0 && (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>
              <Shield size={12} /> Parameters ({queryParams.length})
            </span>
            <div className={styles.queryList}>
              {queryParams.map(item => (
                <div key={item.key} className={styles.queryItem}>
                  <span className={styles.queryKey}>{item.key}</span>
                  <span
                    className={item.isRedacted ? styles.queryValRedacted : styles.queryVal}
                    title={item.value}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Observed Step Duration */}
        <div className={styles.field}>
          <span className={styles.fieldLabel}>
            <Clock size={12} /> Observed Dwell Time
          </span>
          <div className={styles.fieldValue}>
            {isExit ? 'Session concluded (no subsequent event)' : `${durationText} until next step`}
          </div>
        </div>

        {/* Timestamps */}
        <div className={styles.field}>
          <span className={styles.fieldLabel}>
            <Calendar size={12} /> Recorded At
          </span>
          <div className={styles.fieldValue}>
            {formattedTime}
            <span
              style={{
                fontSize: '10px',
                color: 'var(--zen-fg-muted)',
                display: 'block',
                marginTop: '2px',
              }}
            >
              {createdAt}
            </span>
          </div>
        </div>

        {/* Hostname & Visit ID */}
        {(hostname || visitId) && (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>
              <Globe size={12} /> Context
            </span>
            <div className={styles.fieldValue}>
              {hostname && <div>Host: {hostname}</div>}
              {visitId && (
                <div style={{ fontSize: '10px', color: 'var(--zen-fg-muted)', marginTop: '2px' }}>
                  Visit ID: {visitId.slice(0, 16)}...
                </div>
              )}
            </div>
          </div>
        )}

        {/* Badges / Behavioral Indicators */}
        <div className={styles.indicatorList}>
          {isEntry && (
            <span
              className={styles.indicator}
              style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}
            >
              Session Entry
            </span>
          )}
          {isExit && (
            <span
              className={styles.indicator}
              style={{ background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' }}
            >
              Last Activity
            </span>
          )}
          {isRepeated && (
            <span
              className={styles.indicator}
              style={{ background: 'rgba(249, 115, 22, 0.15)', color: '#f97316' }}
            >
              <Repeat size={10} /> Repeated URL
            </span>
          )}
          {isLoop && (
            <span
              className={styles.indicator}
              style={{ background: 'rgba(249, 115, 22, 0.15)', color: '#f97316' }}
            >
              <Repeat size={10} /> In Navigation Loop
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
