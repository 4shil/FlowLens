import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import type React from 'react';
import { AlertTriangle, Eye, Repeat, Zap } from '@/components/icons';
import type { JourneyNodeData } from '@/lib/journey-engine';
import styles from './JourneyGraph.module.css';

export type JourneyNodeRuntimeData = JourneyNodeData & {
  anomalyTag?: string | null;
  isPredicted?: boolean;
  predictedProbability?: number;
};

export type JourneyNodeComponentProps = NodeProps<Node<JourneyNodeRuntimeData, 'journeyNode'>>;

export const JourneyNode: React.FC<JourneyNodeComponentProps> = ({ data, selected }) => {
  const {
    step,
    label,
    eventType,
    colorRole,
    colorHex,
    formattedTime,
    durationText,
    isEntry,
    isExit,
    isLoop,
    anomalyTag,
    isPredicted,
    predictedProbability,
  } = data;

  const roleText = isPredicted
    ? 'Predicted'
    : colorRole === 'entry'
      ? 'Entry'
      : colorRole === 'exit'
        ? 'Last'
        : colorRole === 'repeated'
          ? 'Revisit'
          : colorRole === 'error'
            ? 'Error'
            : colorRole === 'event'
              ? 'Event'
              : 'Page';

  return (
    <div
      className={`${styles.nodeCard} ${selected ? styles.nodeSelected : ''}`}
      style={{
        borderLeftColor: isPredicted ? '#10b981' : colorHex,
        borderStyle: isPredicted ? 'dashed' : undefined,
        boxShadow: anomalyTag
          ? '0 0 0 1px rgba(249, 115, 22, 0.55), 0 4px 12px rgba(249, 115, 22, 0.16)'
          : undefined,
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: colorHex,
          width: 8,
          height: 8,
          border: '2px solid #0f172a',
          visibility: isEntry ? 'hidden' : 'visible',
        }}
      />

      <div className={styles.nodeHeader}>
        <span className={styles.stepBadge}>#{step}</span>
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
        <span style={{ fontSize: '11px', color: 'var(--zen-fg-muted)' }}>{formattedTime}</span>
      </div>

      <div className={styles.nodeTitle} title={label}>
        {eventType === 'event' ? (
          <Zap size={14} color="#a855f7" style={{ flexShrink: 0 }} />
        ) : (
          <Eye size={14} color="#38bdf8" style={{ flexShrink: 0 }} />
        )}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
      </div>

      <div className={styles.nodeFooter}>
        <span className={styles.durationBadge}>
          {isPredicted && predictedProbability != null
            ? `P(next) = ${(predictedProbability * 100).toFixed(1)}%`
            : isExit
              ? 'Session End'
              : `Δt: ${durationText}`}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {anomalyTag && (
            <span
              style={{
                color: '#f97316',
                fontSize: 10,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 2,
              }}
              title={`ML anomaly indicator: ${anomalyTag}`}
            >
              <AlertTriangle size={10} />
              <span>{anomalyTag}</span>
            </span>
          )}
          {isLoop && (
            <span className={styles.loopBadge} title="Navigation cycle / loop detected">
              <Repeat size={11} />
              <span>Loop</span>
            </span>
          )}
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
          visibility: isExit ? 'hidden' : 'visible',
        }}
      />
    </div>
  );
};
