import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
} from '@xyflow/react';
import type React from 'react';
import type { MasterGraphEdgeData } from '@/lib/master-graph-engine';
import styles from './MasterGraph.module.css';

export type MasterGraphEdgeProps = EdgeProps<Edge<MasterGraphEdgeData, 'masterEdge'>>;

export const MasterGraphEdge: React.FC<MasterGraphEdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data,
  selected,
}) => {
  const isSelfLoop = data?.isSelfLoop || sourceX === targetX;

  let edgePath = '';
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (data?.source === data?.target) {
    // Draw a clear curved self-loop arc above the node
    const loopRadius = 48;
    edgePath = `M ${sourceX} ${sourceY} C ${sourceX + loopRadius} ${sourceY - loopRadius * 1.4}, ${targetX - loopRadius} ${targetY - loopRadius * 1.4}, ${targetX} ${targetY}`;
    labelX = (sourceX + targetX) / 2;
    labelY = sourceY - loopRadius * 1.1;
  } else if (isSelfLoop) {
    const [path, lx, ly] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  } else {
    const [path, lx, ly] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      curvature: 0.25,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  }

  const strokeWidth = data?.strokeWidth ?? 2;
  const strokeColor = selected
    ? '#38bdf8'
    : data?.isCycleEdge
      ? '#f97316'
      : (style?.stroke as string) || '#64748b';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: strokeColor,
          strokeWidth: selected ? Math.max(3, strokeWidth + 1) : strokeWidth,
        }}
      />
      {data && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nodrag nopan"
          >
            <span
              className={`${styles.edgeLabelPill} ${selected ? styles.edgeLabelSelected : ''}`}
              title={`${data.sourceLabel} → ${data.targetLabel}: ${data.transitionCount} transitions (${data.avgDurationText} avg)`}
            >
              {data.transitionCount}x{data.avgDurationMs > 0 ? ` · ${data.avgDurationText}` : ''}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};
