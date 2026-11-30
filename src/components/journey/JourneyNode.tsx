import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import React from 'react';
import { Eye, FileText, Repeat, Zap } from '@/components/icons';
import type { JourneyNodeData } from '@/lib/journey-engine';
import styles from './JourneyGraph.module.css';

export type JourneyNodeComponentProps = NodeProps<Node<JourneyNodeData, 'journeyNode'>>;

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
    isRepeated,
    isLoop,
  } = data;

  const roleText =
    colorRole === 'entry'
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
      style={{ borderLeftColor: colorHex }}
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
        <span className={styles.durationBadge}>{isExit ? 'Session End' : `Δt: ${durationText}`}</span>
        {isLoop && (
          <span className={styles.loopBadge} title="Navigation cycle / loop detected">
            <Repeat size={11} />
            <span>Loop</span>
          </span>
        )}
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
