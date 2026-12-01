import type React from 'react';
import Link from '@/components/common/Link';
import { ArrowRight, Clock, ExternalLink, GitBranch, Repeat, Users, X } from '@/components/icons';
import { formatDurationMs } from '@/lib/journey-engine';
import type { MasterGraphEdgeData } from '@/lib/master-graph-engine';
import styles from './MasterGraph.module.css';

export interface MasterEdgeDetailPanelProps {
  edgeData: MasterGraphEdgeData | null;
  websiteId: string;
  onClose: () => void;
}

export const MasterEdgeDetailPanel: React.FC<MasterEdgeDetailPanelProps> = ({
  edgeData,
  websiteId,
  onClose,
}) => {
  if (!edgeData) return null;

  return (
    <div className={styles.detailDrawer} data-test="master-edge-detail-panel">
      <div className={styles.detailHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GitBranch size={15} color="#38bdf8" />
          <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--zen-fg)' }}>
            Transition Details
          </span>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close edge inspection panel"
        >
          <X size={15} />
        </button>
      </div>

      <div className={styles.detailBody}>
        <div
          style={{
            background: 'var(--zen-surface-sunken, #0f172a)',
            border: '1px solid var(--zen-border, #334155)',
            borderRadius: 6,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>Source Page</div>
          <div style={{ fontWeight: 600, color: 'var(--zen-fg)', wordBreak: 'break-all' }}>
            {edgeData.sourceLabel}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#38bdf8' }}>
            <ArrowRight size={13} />
            <span style={{ fontSize: 11 }}>Directed Transition</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>Destination Page</div>
          <div style={{ fontWeight: 600, color: 'var(--zen-fg)', wordBreak: 'break-all' }}>
            {edgeData.targetLabel}
          </div>
        </div>

        <div className={styles.detailGrid}>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>Transition Count</span>
            <span className={styles.detailStatValue} style={{ color: '#38bdf8' }}>
              {edgeData.transitionCount}
            </span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <Users size={10} /> Unique Sessions
            </span>
            <span className={styles.detailStatValue}>{edgeData.uniqueSessions}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <Clock size={10} /> Avg Duration
            </span>
            <span className={styles.detailStatValue}>{edgeData.avgDurationText}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>Share of Outgoing</span>
            <span className={styles.detailStatValue}>{edgeData.percentageOfSourceOutgoing}%</span>
          </div>
        </div>

        <div className={styles.detailStatBox}>
          <span className={styles.detailStatLabel}>Observed Duration Range</span>
          <span style={{ fontSize: 12, color: 'var(--zen-fg)', fontWeight: 500 }}>
            Min {formatDurationMs(edgeData.minDurationMs)} &bull; Max{' '}
            {formatDurationMs(edgeData.maxDurationMs)}
          </span>
        </div>

        <div className={styles.detailStatBox}>
          <span className={styles.detailStatLabel}>Unusual Transitions</span>
          <span
            className={styles.detailStatValue}
            style={{ color: edgeData.unusualTransitionCount > 0 ? '#f97316' : 'var(--zen-fg)' }}
          >
            {edgeData.unusualTransitionCount}
          </span>
        </div>

        {(edgeData.isSelfLoop || edgeData.isCycleEdge) && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 10px',
              borderRadius: 6,
              background: 'rgba(249, 115, 22, 0.14)',
              color: '#f97316',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            <Repeat size={13} />
            <span>
              {edgeData.isSelfLoop
                ? 'Self-loop transition (repeated action on same page)'
                : 'Participates in bidirectional navigation loop'}
            </span>
          </div>
        )}

        {edgeData.sampleSessionIds.length > 0 && (
          <div>
            <div className={styles.detailStatLabel} style={{ marginBottom: 6 }}>
              Inspect Sessions ({edgeData.sampleSessionIds.length})
            </div>
            <div className={styles.sessionLinkList}>
              {edgeData.sampleSessionIds.slice(0, 6).map(sessionId => (
                <Link
                  key={sessionId}
                  href={`/websites/${websiteId}/user-journey?session=${sessionId}`}
                  className={styles.sessionLinkChip}
                  title={`Open journey for session ${sessionId}`}
                >
                  <span>{sessionId.slice(0, 8)}</span>
                  <ExternalLink size={10} />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
