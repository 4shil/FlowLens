import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import type React from 'react';
import { AlertTriangle, Eye, LogIn, LogOut, Repeat, ShieldAlert, Zap } from '@/components/icons';
import type { MasterGraphNodeData } from '@/lib/master-graph-engine';
import styles from './MasterGraph.module.css';

export type MasterNodeRuntimeData = MasterGraphNodeData & {
  isSearchMatch?: boolean;
  isDimmed?: boolean;
  showAnomalyOverlay?: boolean;
};

export type MasterGraphNodeProps = NodeProps<Node<MasterNodeRuntimeData, 'masterNode'>>;

export const MasterGraphNode: React.FC<MasterGraphNodeProps> = ({ data, selected }) => {
  const {
    label,
    kind,
    colorRole,
    colorHex,
    totalVisits,
    uniqueVisitors,
    observedExitRate,
    entryCount,
    visualScale,
    hasLoop,
    unusualSessionCount,
    isSearchMatch,
    isDimmed,
    showAnomalyOverlay = true,
  } = data;

  const hasUnusual = showAnomalyOverlay && (unusualSessionCount || 0) > 0;

  const roleLabel =
    colorRole === 'entry'
      ? 'Entry'
      : colorRole === 'high-exit'
        ? 'High Exit'
        : colorRole === 'event'
          ? 'Event'
          : colorRole === 'error'
            ? 'Error'
            : 'Page';

  // Scale width smoothly based on visit frequency (210px - 268px)
  const scaledWidth = Math.round(210 * Math.min(1.28, Math.max(1, visualScale || 1)));
  const exitPct = Math.round(observedExitRate * 100);

  return (
    <div
      className={`${styles.nodeCard} ${selected ? styles.nodeSelected : ''} ${isSearchMatch ? styles.nodeSearchMatch : ''} ${isDimmed ? styles.nodeDimmed : ''}`}
      style={{
        borderLeftColor: colorHex,
        width: `${scaledWidth}px`,
        boxShadow: hasUnusual ? '0 0 0 1px rgba(249, 115, 22, 0.55), 0 4px 14px rgba(249, 115, 22, 0.14)' : undefined,
      }}
      data-test={`master-node-${data.id}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: colorHex,
          width: 8,
          height: 8,
          border: '2px solid #0f172a',
        }}
      />

      <div className={styles.nodeHeader}>
        <span
          className={styles.roleBadge}
          style={{
            backgroundColor: `${colorHex}22`,
            color: colorHex,
            border: `1px solid ${colorHex}55`,
          }}
        >
          {roleLabel}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {hasUnusual && (
            <span
              title={`${unusualSessionCount} unusual session(s) passed through this node`}
              style={{
                color: '#f97316',
                background: 'rgba(249, 115, 22, 0.14)',
                border: '1px solid rgba(249, 115, 22, 0.38)',
                borderRadius: 999,
                padding: '1px 5px',
                fontSize: 10,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
              }}
              data-test={`master-node-anomaly-badge-${data.id}`}
            >
              <ShieldAlert size={10} />
              <span>{unusualSessionCount}</span>
            </span>
          )}
          {hasLoop && (
            <span
              title="Participates in navigation loop"
              style={{ color: '#f97316', display: 'flex' }}
            >
              <Repeat size={12} />
            </span>
          )}
          <span className={styles.metricPill}>{totalVisits} visits</span>
        </div>
      </div>

      <div className={styles.nodeTitle} title={label}>
        {kind === 'error' ? (
          <AlertTriangle size={14} color="#ef4444" style={{ flexShrink: 0 }} />
        ) : kind === 'event' ? (
          <Zap size={14} color="#a855f7" style={{ flexShrink: 0 }} />
        ) : (
          <Eye size={14} color={colorHex} style={{ flexShrink: 0 }} />
        )}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      </div>

      <div className={styles.nodeMetricsRow}>
        <span>{uniqueVisitors} session(s)</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {entryCount > 0 && (
            <span
              title={`${entryCount} session entries`}
              style={{ color: '#22c55e', display: 'inline-flex', alignItems: 'center', gap: 2 }}
            >
              <LogIn size={10} /> {entryCount}
            </span>
          )}
          <span
            title={`Observed exit rate: ${exitPct}%`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
          >
            <LogOut size={10} /> {exitPct}%
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        style={{
          background: colorHex,
          width: 8,
          height: 8,
          border: '2px solid #0f172a',
        }}
      />
    </div>
  );
};
