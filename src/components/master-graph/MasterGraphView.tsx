import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  MarkerType,
  MiniMap,
  type Node,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minimize2, Share2 } from '@/components/icons';
import type {
  MasterGraphEdgeData,
  MasterGraphNodeData,
  MasterGraphResult,
} from '@/lib/master-graph-engine';
import { MasterEdgeDetailPanel } from './MasterEdgeDetailPanel';
import styles from './MasterGraph.module.css';
import { MasterGraphEdge } from './MasterGraphEdge';
import { MasterGraphNode } from './MasterGraphNode';
import { MasterNodeDetailPanel } from './MasterNodeDetailPanel';

const nodeTypes = {
  masterNode: MasterGraphNode,
};

const edgeTypes = {
  masterEdge: MasterGraphEdge,
};

export interface MasterGraphViewProps {
  graph: MasterGraphResult;
  websiteId: string;
  searchQuery?: string;
  showAnomalyOverlay?: boolean;
  isFullscreen?: boolean;
  onExitFullscreen?: () => void;
  externalSelectedNodeId?: string | null;
  externalSelectedEdgeId?: string | null;
}

export const MasterGraphView: React.FC<MasterGraphViewProps> = ({
  graph,
  websiteId,
  searchQuery = '',
  showAnomalyOverlay = true,
  isFullscreen = false,
  onExitFullscreen,
  externalSelectedNodeId,
  externalSelectedEdgeId,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const hasFittedOnce = useRef(false);

  // Sync external selections (e.g. clicking an insight card)
  useEffect(() => {
    if (externalSelectedEdgeId) {
      setSelectedEdgeId(externalSelectedEdgeId);
      setSelectedNodeId(null);
    } else if (externalSelectedNodeId) {
      setSelectedNodeId(externalSelectedNodeId);
      setSelectedEdgeId(null);
    }
  }, [externalSelectedNodeId, externalSelectedEdgeId]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  // Map nodes while preserving drag positions if node already exists across auto-refresh
  const displayNodes: Node[] = useMemo(() => {
    return graph.nodes.map(n => {
      const matchesSearch =
        normalizedSearch.length > 0 &&
        (n.data.label.toLowerCase().includes(normalizedSearch) ||
          n.data.urlPath.toLowerCase().includes(normalizedSearch));

      return {
        ...n,
        selected: n.id === selectedNodeId,
        data: {
          ...n.data,
          isSearchMatch: matchesSearch,
          isDimmed: normalizedSearch.length > 0 && !matchesSearch,
          showAnomalyOverlay,
        },
      };
    });
  }, [graph.nodes, selectedNodeId, normalizedSearch, showAnomalyOverlay]);

  const displayEdges: Edge[] = useMemo(() => {
    return graph.edges.map(e => ({
      ...e,
      selected: e.id === selectedEdgeId,
      data: {
        ...e.data,
        showAnomalyOverlay,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color:
          e.id === selectedEdgeId
            ? '#38bdf8'
            : (showAnomalyOverlay && e.data.unusualTransitionCount > 0) || e.data.isCycleEdge
              ? '#f97316'
              : '#64748b',
        width: 16,
        height: 16,
      },
    }));
  }, [graph.edges, selectedEdgeId, showAnomalyOverlay]);

  const [nodes, setNodes, onNodesChange] = useNodesState(displayNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(displayEdges);

  useEffect(() => {
    setNodes(prevNodes => {
      // Preserve dragged positions for existing nodes on background refresh
      const prevPositions = new Map(prevNodes.map(pn => [pn.id, pn.position]));
      return displayNodes.map(dn => ({
        ...dn,
        position: prevPositions.get(dn.id) ?? dn.position,
      }));
    });
  }, [displayNodes, setNodes]);

  useEffect(() => {
    setEdges(displayEdges);
  }, [displayEdges, setEdges]);

  const selectedNodeData: MasterGraphNodeData | null = useMemo(() => {
    if (!selectedNodeId) return null;
    const found = graph.nodes.find(n => n.id === selectedNodeId);
    return found?.data ?? null;
  }, [graph.nodes, selectedNodeId]);

  const selectedEdgeData: MasterGraphEdgeData | null = useMemo(() => {
    if (!selectedEdgeId) return null;
    const found = graph.edges.find(e => e.id === selectedEdgeId);
    return found?.data ?? null;
  }, [graph.edges, selectedEdgeId]);

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
  }, []);

  const handleEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
  }, []);

  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }, []);

  if (graph.nodes.length === 0) {
    return (
      <div
        className={styles.graphWrapper}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 10,
          padding: 24,
          textAlign: 'center',
        }}
        data-test="master-graph-empty"
      >
        <Share2 size={32} color="#38bdf8" />
        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--zen-fg)' }}>
          No Navigation Transitions Found
        </div>
        <div style={{ fontSize: 13, color: 'var(--zen-fg-muted)', maxWidth: 420 }}>
          No visitor journeys matched the selected date range and graph filters. Adjust filters or
          record pageview activity to generate the website navigation map.
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.graphWrapper} ${isFullscreen ? styles.graphWrapperFullscreen : ''}`}
      data-test="master-graph-canvas"
    >
      {isFullscreen && onExitFullscreen && (
        <button
          type="button"
          onClick={onExitFullscreen}
          className={styles.actionButton}
          style={{ position: 'absolute', top: 14, left: 14, zIndex: 35 }}
        >
          <Minimize2 size={13} />
          <span>Exit Fullscreen</span>
        </button>
      )}

      {graph.summary.isTruncated && (
        <div
          style={{
            position: 'absolute',
            top: isFullscreen ? 54 : 12,
            left: 14,
            zIndex: 20,
            background: 'rgba(249, 115, 22, 0.16)',
            border: '1px solid rgba(249, 115, 22, 0.45)',
            color: '#f97316',
            borderRadius: 6,
            padding: '4px 10px',
            fontSize: 11,
            fontWeight: 500,
          }}
          data-test="master-graph-truncation-notice"
        >
          Showing top {graph.summary.displayedNodes} of {graph.summary.totalNodesRaw} nodes
        </div>
      )}

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        onInit={instance => {
          if (!hasFittedOnce.current) {
            instance.fitView({ padding: 0.2 });
            hasFittedOnce.current = true;
          }
        }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.15}
        maxZoom={2}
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
            const data = node.data as MasterGraphNodeData | undefined;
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

      {/* Node inspection drawer */}
      {selectedNodeData && (
        <MasterNodeDetailPanel
          nodeData={selectedNodeData}
          websiteId={websiteId}
          onClose={() => setSelectedNodeId(null)}
          onSelectTargetNode={targetId => {
            setSelectedNodeId(targetId);
            setSelectedEdgeId(null);
          }}
        />
      )}

      {/* Edge inspection drawer */}
      {selectedEdgeData && (
        <MasterEdgeDetailPanel
          edgeData={selectedEdgeData}
          websiteId={websiteId}
          onClose={() => setSelectedEdgeId(null)}
        />
      )}
    </div>
  );
};
