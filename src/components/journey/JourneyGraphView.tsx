import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  MiniMap,
  type Node,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from '@/components/icons';
import {
  type JourneyGraphResult,
  type JourneyNodeData,
  reconstructSessionJourney,
} from '@/lib/journey-engine';
import type { SessionActivity } from '@/lib/types';
import styles from './JourneyGraph.module.css';
import { JourneyNode } from './JourneyNode';
import { JourneyStatsCard } from './JourneyStatsCard';
import { NodeDetailPanel } from './NodeDetailPanel';
import { type PlaybackSpeed, useJourneyPlayback } from './useJourneyPlayback';

const nodeTypes = {
  journeyNode: JourneyNode,
};

export interface JourneyGraphViewProps {
  sessionActivity?: SessionActivity[];
  precomputedGraph?: JourneyGraphResult;
  showStats?: boolean;
  showPlayback?: boolean;
  highlightRapidTransitions?: boolean;
  height?: number | string;
  className?: string;
}

export const JourneyGraphView: React.FC<JourneyGraphViewProps> = ({
  sessionActivity = [],
  precomputedGraph,
  showStats = true,
  showPlayback = true,
  highlightRapidTransitions = false,
  height = 560,
  className = '',
}) => {
  // Reconstruct graph or use precomputed
  const graphResult: JourneyGraphResult = useMemo(() => {
    if (precomputedGraph) return precomputedGraph;
    return reconstructSessionJourney(sessionActivity);
  }, [sessionActivity, precomputedGraph]);

  const { nodes: rawNodes, edges: rawEdges, stats } = graphResult;
  const totalSteps = rawNodes.length;

  const [selectedNodeData, setSelectedNodeData] = useState<JourneyNodeData | null>(null);

  // Playback hook
  const {
    currentStepIndex,
    isPlaying,
    speed,
    play,
    pause,
    restart,
    nextStep,
    prevStep,
    seekToStep,
    setSpeed,
  } = useJourneyPlayback({ totalSteps, baseIntervalMs: 1200 });

  // Map nodes with playback highlighting and selection
  const displayNodes: Node[] = useMemo(() => {
    return rawNodes.map((n, index) => {
      const isCurrent = index === currentStepIndex;
      const isFuture = index > currentStepIndex;

      return {
        ...n,
        selected: selectedNodeData?.step === n.data.step,
        className: isCurrent ? styles.nodeActive : undefined,
        style: {
          opacity: isFuture ? 0.35 : 1,
          transition: 'opacity 0.25s ease',
        },
      };
    });
  }, [rawNodes, currentStepIndex, selectedNodeData]);

  // Map edges with playback and rapid-transition highlighting
  const displayEdges: Edge[] = useMemo(() => {
    return rawEdges.map((e, index) => {
      const isEdgeActive = index < currentStepIndex;
      const isCurrentTransition = index === currentStepIndex - 1;
      const isRapid =
        highlightRapidTransitions &&
        typeof e.data?.durationMs === 'number' &&
        e.data.durationMs > 0 &&
        e.data.durationMs <= 1500;

      return {
        ...e,
        animated: isCurrentTransition || isRapid || e.animated,
        style: {
          stroke: isRapid ? '#f97316' : isEdgeActive ? '#38bdf8' : '#475569',
          strokeWidth: isRapid || isEdgeActive ? 2.5 : 1.5,
          strokeDasharray: isRapid ? '5 3' : undefined,
          opacity: index >= currentStepIndex ? 0.25 : 0.85,
          transition: 'all 0.25s ease',
        },
      };
    });
  }, [rawEdges, currentStepIndex, highlightRapidTransitions]);

  const [nodes, setNodes, onNodesChange] = useNodesState(displayNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(displayEdges);

  // Sync state whenever displayNodes or displayEdges change
  useEffect(() => {
    setNodes(displayNodes);
  }, [displayNodes, setNodes]);

  useEffect(() => {
    setEdges(displayEdges);
  }, [displayEdges, setEdges]);

  // Node click handler
  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeData((node.data as JourneyNodeData) || null);
  }, []);

  // Pane click deselects node
  const handlePaneClick = useCallback(() => {
    setSelectedNodeData(null);
  }, []);

  if (totalSteps === 0) {
    return (
      <div
        className={`${styles.graphWrapper} ${className}`}
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 12,
        }}
        data-test="journey-graph-empty"
        data-testid="journey-graph-empty"
      >
        <div style={{ color: 'var(--zen-fg-muted)', fontSize: '14px' }}>
          No journey events recorded for this session.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} className={className}>
      <div
        className={styles.graphWrapper}
        style={{ height }}
        data-test="journey-graph-canvas"
        data-testid="journey-graph-canvas"
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          onPaneClick={handlePaneClick}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.2}
          maxZoom={1.5}
          nodesConnectable={false}
          nodesDraggable={true}
          elementsSelectable={true}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1.2}
            color="rgba(255, 255, 255, 0.08)"
          />
          <Controls
            showInteractive={false}
            style={{
              background: 'var(--zen-surface, #1e293b)',
              borderColor: 'var(--zen-border, #334155)',
              borderRadius: 6,
              overflow: 'hidden',
            }}
          />
          <MiniMap
            nodeColor={node => {
              const data = node.data as JourneyNodeData | undefined;
              return data?.colorHex || '#38bdf8';
            }}
            nodeStrokeWidth={2}
            nodeBorderRadius={4}
            maskColor="rgba(15, 23, 42, 0.75)"
            style={{
              background: 'var(--zen-surface-sunken, #0f172a)',
              border: '1px solid var(--zen-border, #334155)',
              borderRadius: 6,
            }}
          />
        </ReactFlow>

        {/* Floating Node Details Panel */}
        {selectedNodeData && (
          <NodeDetailPanel nodeData={selectedNodeData} onClose={() => setSelectedNodeData(null)} />
        )}

        {/* Floating Playback Bar */}
        {showPlayback && totalSteps > 1 && (
          <div
            className={styles.playbackBar}
            data-test="journey-playback-bar"
            data-testid="journey-playback-bar"
          >
            <button
              type="button"
              className={styles.closeButton}
              onClick={restart}
              title="Restart journey"
              aria-label="Restart journey"
            >
              <RotateCcw size={14} />
            </button>

            <button
              type="button"
              className={styles.closeButton}
              onClick={prevStep}
              disabled={currentStepIndex <= 0}
              title="Previous step"
              aria-label="Previous step"
            >
              <SkipBack size={14} />
            </button>

            <button
              type="button"
              className={styles.closeButton}
              onClick={isPlaying ? pause : play}
              title={isPlaying ? 'Pause playback' : 'Play journey'}
              aria-label={isPlaying ? 'Pause playback' : 'Play journey'}
              style={{
                background: 'rgba(56, 189, 248, 0.2)',
                color: '#38bdf8',
                borderRadius: '50%',
                padding: '6px',
              }}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>

            <button
              type="button"
              className={styles.closeButton}
              onClick={nextStep}
              disabled={currentStepIndex >= totalSteps - 1}
              title="Next step"
              aria-label="Next step"
            >
              <SkipForward size={14} />
            </button>

            <input
              type="range"
              min={0}
              max={totalSteps - 1}
              value={currentStepIndex}
              onChange={e => seekToStep(Number(e.target.value))}
              className={styles.scrubberTrack}
              aria-label="Playback timeline scrubber"
            />

            <span
              style={{
                fontSize: '11px',
                color: 'var(--zen-fg)',
                minWidth: '45px',
                textAlign: 'center',
              }}
            >
              {`${currentStepIndex + 1} / ${totalSteps}`}
            </span>

            <select
              value={speed}
              onChange={e => setSpeed(Number(e.target.value) as PlaybackSpeed)}
              className={styles.speedSelect}
              aria-label="Playback speed"
            >
              <option value={0.5}>0.5x</option>
              <option value={1}>1.0x</option>
              <option value={2}>2.0x</option>
            </select>
          </div>
        )}
      </div>

      {/* Accompanying Stats Card */}
      {showStats && <JourneyStatsCard stats={stats} />}
    </div>
  );
};
