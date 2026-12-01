import type React from 'react';
import Link from '@/components/common/Link';
import { ArrowRight, ExternalLink, Eye, LogIn, LogOut, Users, X } from '@/components/icons';
import type { MasterGraphNodeData } from '@/lib/master-graph-engine';
import styles from './MasterGraph.module.css';

export interface MasterNodeDetailPanelProps {
  nodeData: MasterGraphNodeData | null;
  websiteId: string;
  onClose: () => void;
  onSelectTargetNode?: (targetId: string) => void;
}

export const MasterNodeDetailPanel: React.FC<MasterNodeDetailPanelProps> = ({
  nodeData,
  websiteId,
  onClose,
  onSelectTargetNode,
}) => {
  if (!nodeData) return null;

  const exitRatePct = (nodeData.observedExitRate * 100).toFixed(1);

  return (
    <div className={styles.detailDrawer} data-test="master-node-detail-panel">
      <div className={styles.detailHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span
            className={styles.roleBadge}
            style={{
              backgroundColor: `${nodeData.colorHex}22`,
              color: nodeData.colorHex,
              border: `1px solid ${nodeData.colorHex}55`,
            }}
          >
            {nodeData.kind}
          </span>
          <span
            style={{
              fontWeight: 600,
              fontSize: 13,
              color: 'var(--zen-fg)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={nodeData.urlPath}
          >
            {nodeData.label}
          </span>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close node inspection panel"
        >
          <X size={15} />
        </button>
      </div>

      <div className={styles.detailBody}>
        <div>
          <div className={styles.detailStatLabel} style={{ marginBottom: 4 }}>
            Page / Identifier URL
          </div>
          <div
            style={{
              background: 'var(--zen-surface-sunken, #0f172a)',
              padding: '6px 8px',
              borderRadius: 6,
              border: '1px solid var(--zen-border, #334155)',
              wordBreak: 'break-all',
              fontFamily: 'monospace',
              fontSize: 11,
              color: 'var(--zen-fg)',
            }}
          >
            {nodeData.urlPath}
          </div>
        </div>

        <div className={styles.detailGrid}>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <Eye size={10} /> Total Visits
            </span>
            <span className={styles.detailStatValue}>{nodeData.totalVisits}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <Users size={10} /> Unique Visitors
            </span>
            <span className={styles.detailStatValue}>{nodeData.uniqueVisitors}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>Incoming Transitions</span>
            <span className={styles.detailStatValue}>{nodeData.incomingTransitions}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>Outgoing Transitions</span>
            <span className={styles.detailStatValue}>{nodeData.outgoingTransitions}</span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <LogIn size={10} color="#22c55e" /> Entry Count
            </span>
            <span className={styles.detailStatValue} style={{ color: '#22c55e' }}>
              {nodeData.entryCount}
            </span>
          </div>
          <div className={styles.detailStatBox}>
            <span className={styles.detailStatLabel}>
              <LogOut size={10} color="#f97316" /> Exit Count
            </span>
            <span className={styles.detailStatValue} style={{ color: '#f97316' }}>
              {nodeData.exitCount}
            </span>
          </div>
        </div>

        <div className={styles.detailStatBox}>
          <span className={styles.detailStatLabel}>Observed Exit Rate</span>
          <span className={styles.detailStatValue}>{exitRatePct}%</span>
          <span style={{ fontSize: 10, color: 'var(--zen-fg-muted)' }}>
            Final recorded event in {nodeData.exitCount} of {nodeData.totalVisits} visit(s)
          </span>
        </div>

        <div className={styles.detailStatBox}>
          <span className={styles.detailStatLabel}>Unusual Sessions Passing Through</span>
          <span
            className={styles.detailStatValue}
            style={{ color: nodeData.unusualSessionCount > 0 ? '#f97316' : 'var(--zen-fg)' }}
          >
            {nodeData.unusualSessionCount}
          </span>
        </div>

        <div>
          <div className={styles.detailStatLabel} style={{ marginBottom: 6 }}>
            Most Common Next Pages
          </div>
          {nodeData.mostCommonNextPages.length === 0 ? (
            <div style={{ color: 'var(--zen-fg-muted)', fontSize: 11 }}>
              No outgoing transitions recorded from this node.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {nodeData.mostCommonNextPages.map(next => (
                <button
                  key={next.targetId}
                  type="button"
                  onClick={() => onSelectTargetNode?.(next.targetId)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: 'var(--zen-surface-sunken, #0f172a)',
                    border: '1px solid var(--zen-border, #334155)',
                    borderRadius: 6,
                    padding: '6px 8px',
                    color: 'var(--zen-fg)',
                    fontSize: 11,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ArrowRight size={11} color="#38bdf8" />
                    {next.label}
                  </span>
                  <span style={{ color: '#38bdf8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {next.count}x ({next.percentage}%)
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {nodeData.sampleSessionIds.length > 0 && (
          <div>
            <div className={styles.detailStatLabel} style={{ marginBottom: 6 }}>
              Inspect Sessions ({nodeData.sampleSessionIds.length})
            </div>
            <div className={styles.sessionLinkList}>
              {nodeData.sampleSessionIds.slice(0, 6).map(sessionId => (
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
