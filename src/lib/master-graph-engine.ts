import { formatDurationMs, normalizeUrlPath, sanitizeQueryString } from './journey-engine';

export type MasterNodeColorRole = 'entry' | 'page' | 'high-exit' | 'event' | 'error';

export type MasterNodeKind = 'page' | 'event' | 'error';

export interface RawNavigationEvent {
  sessionId: string;
  visitId?: string | null;
  createdAt: Date | string;
  urlPath?: string | null;
  urlQuery?: string | null;
  eventType: number;
  eventName?: string | null;
  device?: string | null;
  browser?: string | null;
  os?: string | null;
  country?: string | null;
  hostname?: string | null;
  anomalyClassification?: 'normal' | 'unusual' | string | null;
}

export interface NextPageSummary {
  targetId: string;
  label: string;
  count: number;
  percentage: number;
}

export interface MasterGraphNodeData extends Record<string, unknown> {
  id: string;
  label: string;
  urlPath: string;
  kind: MasterNodeKind;
  colorRole: MasterNodeColorRole;
  colorHex: string;
  totalVisits: number;
  uniqueVisitors: number;
  incomingTransitions: number;
  outgoingTransitions: number;
  entryCount: number;
  exitCount: number;
  entryShare: number;
  observedExitRate: number;
  visualScale: number;
  mostCommonNextPages: NextPageSummary[];
  sampleSessionIds: string[];
  hasLoop: boolean;
  unusualSessionCount: number;
}

export interface MasterGraphNode {
  id: string;
  type: 'masterNode';
  position: { x: number; y: number };
  data: MasterGraphNodeData;
}

export interface MasterGraphEdgeData extends Record<string, unknown> {
  id: string;
  source: string;
  target: string;
  sourceLabel: string;
  targetLabel: string;
  transitionCount: number;
  uniqueSessions: number;
  avgDurationMs: number;
  avgDurationText: string;
  minDurationMs: number;
  maxDurationMs: number;
  percentageOfSourceOutgoing: number;
  strokeWidth: number;
  isSelfLoop: boolean;
  isCycleEdge: boolean;
  sampleSessionIds: string[];
  unusualTransitionCount: number;
}

export interface MasterGraphEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  animated?: boolean;
  label?: string;
  data: MasterGraphEdgeData;
}

export interface MasterGraphLoopPattern {
  path: string[];
  label: string;
  occurrences: number;
  uniqueSessions: number;
}

export interface MasterGraphSummary {
  totalSessions: number;
  totalTraces: number;
  totalEvents: number;
  totalTransitions: number;
  totalNodesRaw: number;
  displayedNodes: number;
  totalEdgesRaw: number;
  displayedEdges: number;
  isTruncated: boolean;
  topEntryPage: { label: string; count: number } | null;
  topExitPage: { label: string; count: number; exitRate: number } | null;
  loopPatternsCount: number;
  availableDevices: string[];
  availableBrowsers: string[];
  availableEntryPages: string[];
  availableExitPages: string[];
}

export interface MasterGraphResult {
  nodes: MasterGraphNode[];
  edges: MasterGraphEdge[];
  loopPatterns: MasterGraphLoopPattern[];
  summary: MasterGraphSummary;
}

export interface MasterGraphOptions {
  eventMode?: 'all' | 'pageviews' | 'events';
  sessionClassification?: 'all' | 'normal' | 'unusual';
  device?: string;
  browser?: string;
  entryPage?: string;
  exitPage?: string;
  minTransitionFrequency?: number;
  maxNodes?: number;
  simplifiedMode?: boolean;
  deduplicateJitterMs?: number;
  maxSampleSessions?: number;
}

export function getMasterNodeColorHex(role: MasterNodeColorRole): string {
  switch (role) {
    case 'entry':
      return '#22c55e'; // Green: Common entry points
    case 'page':
      return '#38bdf8'; // Blue: Regular pages
    case 'high-exit':
      return '#f97316'; // Orange: High observed exit rate
    case 'event':
      return '#a855f7'; // Purple: Custom events
    case 'error':
      return '#ef4444'; // Red: Recorded errors only
    default:
      return '#38bdf8';
  }
}

export interface NormalizedNodeIdentifier {
  nodeId: string;
  label: string;
  urlPath: string;
  kind: MasterNodeKind;
}

/**
 * Normalizes an event into a stable, privacy-safe graph node identifier.
 */
export function normalizeMasterNodeIdentifier(event: {
  urlPath?: string | null;
  urlQuery?: string | null;
  eventType: number;
  eventName?: string | null;
}): NormalizedNodeIdentifier {
  const normalizedPath = normalizeUrlPath(event.urlPath);
  const trimmedEventName = event.eventName?.trim() || '';
  const sanitizedQuery = sanitizeQueryString(event.urlQuery);
  const cleanUrlPath = sanitizedQuery ? `${normalizedPath}${sanitizedQuery}` : normalizedPath;

  const isError =
    trimmedEventName.toLowerCase().includes('error') ||
    normalizedPath === '/500' ||
    normalizedPath === '/404' ||
    normalizedPath.startsWith('/error');

  if (isError) {
    const label = trimmedEventName || normalizedPath;
    return {
      nodeId: `error:${label}`,
      label,
      urlPath: cleanUrlPath,
      kind: 'error',
    };
  }

  const isCustomEvent = event.eventType === 2 || Boolean(trimmedEventName);
  if (isCustomEvent) {
    const label = trimmedEventName || normalizedPath;
    return {
      nodeId: `event:${label}`,
      label,
      urlPath: cleanUrlPath,
      kind: 'event',
    };
  }

  return {
    nodeId: `page:${normalizedPath}`,
    label: normalizedPath,
    urlPath: normalizedPath,
    kind: 'page',
  };
}

interface NormalizedTraceStep {
  nodeId: string;
  label: string;
  urlPath: string;
  kind: MasterNodeKind;
  timestampMs: number;
  sessionId: string;
  isUnusual: boolean;
}

/**
 * Checks if a node matches a user-supplied entry/exit page filter string.
 */
function matchesPageFilter(step: NormalizedNodeIdentifier, filterValue?: string): boolean {
  if (!filterValue?.trim()) {
    return true;
  }
  const target = filterValue.trim().toLowerCase();
  if (step.nodeId.toLowerCase() === target || step.label.toLowerCase() === target) {
    return true;
  }
  if (step.kind === 'page' && normalizeUrlPath(filterValue) === step.label) {
    return true;
  }
  return false;
}

/**
 * Computes deterministic layered DAG layout positions starting from entry nodes.
 */
function computeMasterGraphLayout(
  nodeIds: string[],
  nodeMetaMap: Map<string, { entryCount: number; totalVisits: number }>,
  edges: Array<{ source: string; target: string; transitionCount: number }>,
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (nodeIds.length === 0) {
    return positions;
  }

  const nodeSet = new Set(nodeIds);
  const outgoing = new Map<string, Array<{ target: string; weight: number }>>();
  const incomingCount = new Map<string, number>();

  for (const id of nodeIds) {
    outgoing.set(id, []);
    incomingCount.set(id, 0);
  }

  for (const edge of edges) {
    if (!nodeSet.has(edge.source) || !nodeSet.has(edge.target) || edge.source === edge.target) {
      continue;
    }
    outgoing.get(edge.source)?.push({ target: edge.target, weight: edge.transitionCount });
    incomingCount.set(edge.target, (incomingCount.get(edge.target) || 0) + 1);
  }

  // Sort outgoing edges by weight descending so BFS follows primary flow
  for (const list of outgoing.values()) {
    list.sort((a, b) => b.weight - a.weight);
  }

  // Pick root seeds: nodes with entryCount > 0 or zero incoming edges, ordered by entry/visits
  const roots = [...nodeIds].sort((a, b) => {
    const metaA = nodeMetaMap.get(a);
    const metaB = nodeMetaMap.get(b);
    const scoreA = (metaA?.entryCount || 0) * 10 + (metaA?.totalVisits || 0);
    const scoreB = (metaB?.entryCount || 0) * 10 + (metaB?.totalVisits || 0);
    return scoreB - scoreA;
  });

  const ranks = new Map<string, number>();
  const queue: string[] = [];

  for (const id of roots) {
    const meta = nodeMetaMap.get(id);
    if ((meta?.entryCount || 0) > 0 || (incomingCount.get(id) || 0) === 0) {
      ranks.set(id, 0);
      queue.push(id);
    }
  }

  if (queue.length === 0 && roots.length > 0) {
    ranks.set(roots[0], 0);
    queue.push(roots[0]);
  }

  // BFS rank assignment
  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const currentRank = ranks.get(current) || 0;
    const neighbors = outgoing.get(current) || [];

    for (const { target } of neighbors) {
      if (!ranks.has(target)) {
        ranks.set(target, currentRank + 1);
        queue.push(target);
      }
    }
  }

  // Handle any disconnected components not reached from roots
  for (const id of roots) {
    if (!ranks.has(id)) {
      ranks.set(id, 0);
      const subQueue = [id];
      let subHead = 0;
      while (subHead < subQueue.length) {
        const current = subQueue[subHead++];
        const currentRank = ranks.get(current) || 0;
        for (const { target } of outgoing.get(current) || []) {
          if (!ranks.has(target)) {
            ranks.set(target, currentRank + 1);
            subQueue.push(target);
          }
        }
      }
    }
  }

  // Group by rank column and balance spacing
  const columns = new Map<number, string[]>();
  for (const id of nodeIds) {
    const rank = ranks.get(id) || 0;
    const col = columns.get(rank) || [];
    col.push(id);
    columns.set(rank, col);
  }

  const colSpacing = 310;
  const rowSpacing = 145;

  const sortedRanks = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const rank of sortedRanks) {
    const colNodes = columns.get(rank) || [];
    colNodes.sort((a, b) => {
      const visitsA = nodeMetaMap.get(a)?.totalVisits || 0;
      const visitsB = nodeMetaMap.get(b)?.totalVisits || 0;
      return visitsB - visitsA;
    });

    // Vertically center each column around y = 0
    const totalHeight = (colNodes.length - 1) * rowSpacing;
    const startY = -totalHeight / 2;

    colNodes.forEach((id, rowIdx) => {
      positions.set(id, {
        x: rank * colSpacing,
        y: Math.round(startY + rowIdx * rowSpacing),
      });
    });
  }

  return positions;
}

/**
 * Builds an aggregated Directly-Follows Graph (DFG) from bounded raw navigation events.
 * Strictly traces events within individual session/visit boundaries so unrelated sessions never merge.
 */
export function buildMasterNavigationGraph(
  rawEvents: RawNavigationEvent[],
  options: MasterGraphOptions = {},
): MasterGraphResult {
  const emptyResult: MasterGraphResult = {
    nodes: [],
    edges: [],
    loopPatterns: [],
    summary: {
      totalSessions: 0,
      totalTraces: 0,
      totalEvents: 0,
      totalTransitions: 0,
      totalNodesRaw: 0,
      displayedNodes: 0,
      totalEdgesRaw: 0,
      displayedEdges: 0,
      isTruncated: false,
      topEntryPage: null,
      topExitPage: null,
      loopPatternsCount: 0,
      availableDevices: [],
      availableBrowsers: [],
      availableEntryPages: [],
      availableExitPages: [],
    },
  };

  if (!rawEvents || rawEvents.length === 0) {
    return emptyResult;
  }

  const eventMode = options.eventMode ?? 'all';
  const jitterMs = options.deduplicateJitterMs ?? 250;
  const maxSampleSessions = options.maxSampleSessions ?? 25;
  const simplifiedMode = Boolean(options.simplifiedMode);
  const minTransitionFrequency = Math.max(
    1,
    options.minTransitionFrequency ?? (simplifiedMode ? 2 : 1),
  );
  const maxNodes = Math.max(1, options.maxNodes ?? (simplifiedMode ? 20 : 40));

  // Collect metadata facets across raw dataset for filter dropdowns
  const devicesSet = new Set<string>();
  const browsersSet = new Set<string>();

  for (const evt of rawEvents) {
    if (evt.device?.trim()) devicesSet.add(evt.device.trim());
    if (evt.browser?.trim()) browsersSet.add(evt.browser.trim());
  }

  // 1. Group raw events strictly by trace (sessionId + visitId) so unrelated sessions never connect
  const tracesByKey = new Map<string, RawNavigationEvent[]>();

  for (const evt of rawEvents) {
    if (!evt.sessionId) continue;
    // Ignore performance telemetry events (eventType === 5)
    if (evt.eventType === 5) continue;

    // Device & browser filter
    if (
      options.device?.trim() &&
      (evt.device || '').toLowerCase() !== options.device.trim().toLowerCase()
    ) {
      continue;
    }
    if (
      options.browser?.trim() &&
      (evt.browser || '').toLowerCase() !== options.browser.trim().toLowerCase()
    ) {
      continue;
    }

    // Session anomaly classification filter
    if (options.sessionClassification === 'unusual' && evt.anomalyClassification !== 'unusual') {
      continue;
    }
    if (options.sessionClassification === 'normal' && evt.anomalyClassification !== 'normal') {
      continue;
    }

    const traceKey = `${evt.sessionId}::${evt.visitId || 'default'}`;
    const list = tracesByKey.get(traceKey);
    if (list) {
      list.push(evt);
    } else {
      tracesByKey.set(traceKey, [evt]);
    }
  }

  // 2. Sort, normalize, filter by eventMode, and deduplicate jitter per trace
  const entryPagesFacet = new Set<string>();
  const exitPagesFacet = new Set<string>();
  const validTraces: NormalizedTraceStep[][] = [];

  for (const events of tracesByKey.values()) {
    const sorted = [...events].sort((a, b) => {
      const tA = new Date(a.createdAt).getTime();
      const tB = new Date(b.createdAt).getTime();
      if (Number.isNaN(tA) || Number.isNaN(tB)) return 0;
      return tA - tB;
    });

    const normalizedTrace: NormalizedTraceStep[] = [];

    for (const evt of sorted) {
      const timestampMs = new Date(evt.createdAt).getTime();
      if (Number.isNaN(timestampMs)) continue;

      const norm = normalizeMasterNodeIdentifier(evt);

      // Event type filtering
      if (eventMode === 'pageviews' && norm.kind === 'event') {
        continue;
      }
      if (eventMode === 'events' && norm.kind === 'page') {
        continue;
      }

      // Deduplicate rapid accidental double-fires within jitter window
      if (normalizedTrace.length > 0) {
        const prev = normalizedTrace[normalizedTrace.length - 1];
        if (prev.nodeId === norm.nodeId && Math.abs(timestampMs - prev.timestampMs) <= jitterMs) {
          continue;
        }
      }

      normalizedTrace.push({
        ...norm,
        timestampMs,
        sessionId: evt.sessionId,
        isUnusual: evt.anomalyClassification === 'unusual',
      });
    }

    if (normalizedTrace.length === 0) continue;

    const firstStep = normalizedTrace[0];
    const lastStep = normalizedTrace[normalizedTrace.length - 1];
    entryPagesFacet.add(firstStep.label);
    exitPagesFacet.add(lastStep.label);

    if (!matchesPageFilter(firstStep, options.entryPage)) {
      continue;
    }
    if (!matchesPageFilter(lastStep, options.exitPage)) {
      continue;
    }

    validTraces.push(normalizedTrace);
  }

  if (validTraces.length === 0) {
    return {
      ...emptyResult,
      summary: {
        ...emptyResult.summary,
        availableDevices: Array.from(devicesSet).sort(),
        availableBrowsers: Array.from(browsersSet).sort(),
        availableEntryPages: Array.from(entryPagesFacet).sort(),
        availableExitPages: Array.from(exitPagesFacet).sort(),
      },
    };
  }

  // 3. Accumulate DFG nodes, edges, and loop patterns
  interface NodeAccumulator {
    id: string;
    label: string;
    urlPath: string;
    kind: MasterNodeKind;
    totalVisits: number;
    uniqueSessions: Set<string>;
    incomingTransitions: number;
    outgoingTransitions: number;
    entryCount: number;
    exitCount: number;
    sampleSessionIds: string[];
    sampleSessionSet: Set<string>;
    unusualSessions: Set<string>;
  }

  interface EdgeAccumulator {
    id: string;
    source: string;
    target: string;
    sourceLabel: string;
    targetLabel: string;
    transitionCount: number;
    uniqueSessions: Set<string>;
    durationSumMs: number;
    durationCount: number;
    minDurationMs: number;
    maxDurationMs: number;
    sampleSessionIds: string[];
    sampleSessionSet: Set<string>;
    unusualTransitionCount: number;
  }

  const nodeMap = new Map<string, NodeAccumulator>();
  const edgeMap = new Map<string, EdgeAccumulator>();
  const loopPatternMap = new Map<
    string,
    { path: string[]; label: string; occurrences: number; uniqueSessions: Set<string> }
  >();
  const globalSessions = new Set<string>();
  let totalEventsCount = 0;
  let totalTransitionsCount = 0;

  const ensureNode = (step: NormalizedTraceStep): NodeAccumulator => {
    let acc = nodeMap.get(step.nodeId);
    if (!acc) {
      acc = {
        id: step.nodeId,
        label: step.label,
        urlPath: step.urlPath,
        kind: step.kind,
        totalVisits: 0,
        uniqueSessions: new Set<string>(),
        incomingTransitions: 0,
        outgoingTransitions: 0,
        entryCount: 0,
        exitCount: 0,
        sampleSessionIds: [],
        sampleSessionSet: new Set<string>(),
        unusualSessions: new Set<string>(),
      };
      nodeMap.set(step.nodeId, acc);
    }
    return acc;
  };

  for (const trace of validTraces) {
    const traceLength = trace.length;
    const seenInTrace = new Map<string, number>();

    for (let i = 0; i < traceLength; i++) {
      const step = trace[i];
      totalEventsCount++;
      globalSessions.add(step.sessionId);

      const nodeAcc = ensureNode(step);
      nodeAcc.totalVisits++;
      nodeAcc.uniqueSessions.add(step.sessionId);
      if (step.isUnusual) {
        nodeAcc.unusualSessions.add(step.sessionId);
      }

      if (
        !nodeAcc.sampleSessionSet.has(step.sessionId) &&
        nodeAcc.sampleSessionIds.length < maxSampleSessions
      ) {
        nodeAcc.sampleSessionSet.add(step.sessionId);
        nodeAcc.sampleSessionIds.push(step.sessionId);
      }

      if (i === 0) nodeAcc.entryCount++;
      if (i === traceLength - 1) nodeAcc.exitCount++;

      // Detect repeated loops inside this trace (A -> ... -> A)
      const prevIdx = seenInTrace.get(step.nodeId);
      if (prevIdx !== undefined) {
        const cycleSlice = trace.slice(prevIdx, i + 1).map(s => s.label);
        const loopKey = cycleSlice.join(' -> ');
        let loopAcc = loopPatternMap.get(loopKey);
        if (!loopAcc) {
          loopAcc = {
            path: cycleSlice,
            label: loopKey,
            occurrences: 0,
            uniqueSessions: new Set<string>(),
          };
          loopPatternMap.set(loopKey, loopAcc);
        }
        loopAcc.occurrences++;
        loopAcc.uniqueSessions.add(step.sessionId);
      }
      seenInTrace.set(step.nodeId, i);

      // Direct transition i -> i + 1
      if (i < traceLength - 1) {
        const nextStep = trace[i + 1];
        const nextAcc = ensureNode(nextStep);

        nodeAcc.outgoingTransitions++;
        nextAcc.incomingTransitions++;
        totalTransitionsCount++;

        const edgeId = `${step.nodeId}=>${nextStep.nodeId}`;
        let edgeAcc = edgeMap.get(edgeId);
        if (!edgeAcc) {
          edgeAcc = {
            id: edgeId,
            source: step.nodeId,
            target: nextStep.nodeId,
            sourceLabel: step.label,
            targetLabel: nextStep.label,
            transitionCount: 0,
            uniqueSessions: new Set<string>(),
            durationSumMs: 0,
            durationCount: 0,
            minDurationMs: Number.POSITIVE_INFINITY,
            maxDurationMs: 0,
            sampleSessionIds: [],
            sampleSessionSet: new Set<string>(),
            unusualTransitionCount: 0,
          };
          edgeMap.set(edgeId, edgeAcc);
        }

        edgeAcc.transitionCount++;
        edgeAcc.uniqueSessions.add(step.sessionId);
        if (step.isUnusual) {
          edgeAcc.unusualTransitionCount++;
        }

        if (
          !edgeAcc.sampleSessionSet.has(step.sessionId) &&
          edgeAcc.sampleSessionIds.length < maxSampleSessions
        ) {
          edgeAcc.sampleSessionSet.add(step.sessionId);
          edgeAcc.sampleSessionIds.push(step.sessionId);
        }

        const deltaMs = Math.max(0, nextStep.timestampMs - step.timestampMs);
        edgeAcc.durationSumMs += deltaMs;
        edgeAcc.durationCount++;
        if (deltaMs < edgeAcc.minDurationMs) edgeAcc.minDurationMs = deltaMs;
        if (deltaMs > edgeAcc.maxDurationMs) edgeAcc.maxDurationMs = deltaMs;
      }
    }
  }

  // 4. Filter nodes & edges for display (maxNodes and minTransitionFrequency)
  const totalNodesRaw = nodeMap.size;
  const totalEdgesRaw = edgeMap.size;

  const sortedNodesRaw = Array.from(nodeMap.values()).sort((a, b) => {
    if (b.totalVisits !== a.totalVisits) return b.totalVisits - a.totalVisits;
    if (b.entryCount !== a.entryCount) return b.entryCount - a.entryCount;
    return a.id.localeCompare(b.id);
  });

  const keptNodesAcc = sortedNodesRaw.slice(0, maxNodes);
  const keptNodeIds = new Set(keptNodesAcc.map(n => n.id));
  const isTruncated = totalNodesRaw > keptNodesAcc.length;

  // Build outgoing map for "most common next pages" before pruning display thresholds
  const outgoingEdgesBySource = new Map<string, EdgeAccumulator[]>();
  for (const edge of edgeMap.values()) {
    const list = outgoingEdgesBySource.get(edge.source) || [];
    list.push(edge);
    outgoingEdgesBySource.set(edge.source, list);
  }

  const keptEdgesAcc = Array.from(edgeMap.values()).filter(
    e =>
      e.transitionCount >= minTransitionFrequency &&
      keptNodeIds.has(e.source) &&
      keptNodeIds.has(e.target),
  );

  // Determine cycle participation among kept edges (self-loops or mutual bidirectional pairs)
  const edgePairKeys = new Set(keptEdgesAcc.map(e => `${e.source}->${e.target}`));
  const nodesInLoops = new Set<string>();
  for (const edge of keptEdgesAcc) {
    if (edge.source === edge.target || edgePairKeys.has(`${edge.target}->${edge.source}`)) {
      nodesInLoops.add(edge.source);
      nodesInLoops.add(edge.target);
    }
  }

  // Visual scaling ranges
  const maxNodeVisits = keptNodesAcc.reduce((max, n) => Math.max(max, n.totalVisits), 1);
  const maxEdgeCount = keptEdgesAcc.reduce((max, e) => Math.max(max, e.transitionCount), 1);
  const totalTraces = validTraces.length;

  // Compute deterministic layout
  const layoutPositions = computeMasterGraphLayout(
    keptNodesAcc.map(n => n.id),
    nodeMap,
    keptEdgesAcc,
  );

  const nodes: MasterGraphNode[] = keptNodesAcc.map(acc => {
    const entryShare = totalTraces > 0 ? acc.entryCount / totalTraces : 0;
    const observedExitRate = acc.totalVisits > 0 ? acc.exitCount / acc.totalVisits : 0;

    let colorRole: MasterNodeColorRole = 'page';
    if (acc.kind === 'error') {
      colorRole = 'error';
    } else if (acc.kind === 'event') {
      colorRole = 'event';
    } else if (
      observedExitRate >= 0.5 &&
      acc.exitCount >= 1 &&
      !(acc.entryCount > acc.exitCount && entryShare >= 0.25)
    ) {
      colorRole = 'high-exit';
    } else if (
      acc.entryCount > 0 &&
      (entryShare >= 0.15 || acc.entryCount / acc.totalVisits >= 0.35)
    ) {
      colorRole = 'entry';
    }

    const visualScale = 1 + (acc.totalVisits / maxNodeVisits) * 0.35;

    const rawOutgoing = (outgoingEdgesBySource.get(acc.id) || []).sort(
      (a, b) => b.transitionCount - a.transitionCount,
    );
    const mostCommonNextPages: NextPageSummary[] = rawOutgoing.slice(0, 5).map(e => ({
      targetId: e.target,
      label: e.targetLabel,
      count: e.transitionCount,
      percentage:
        acc.outgoingTransitions > 0
          ? Math.round((e.transitionCount / acc.outgoingTransitions) * 1000) / 10
          : 0,
    }));

    return {
      id: acc.id,
      type: 'masterNode',
      position: layoutPositions.get(acc.id) || { x: 0, y: 0 },
      data: {
        id: acc.id,
        label: acc.label,
        urlPath: acc.urlPath,
        kind: acc.kind,
        colorRole,
        colorHex: getMasterNodeColorHex(colorRole),
        totalVisits: acc.totalVisits,
        uniqueVisitors: acc.uniqueSessions.size,
        incomingTransitions: acc.incomingTransitions,
        outgoingTransitions: acc.outgoingTransitions,
        entryCount: acc.entryCount,
        exitCount: acc.exitCount,
        entryShare,
        observedExitRate,
        visualScale,
        mostCommonNextPages,
        sampleSessionIds: acc.sampleSessionIds,
        hasLoop: nodesInLoops.has(acc.id),
        unusualSessionCount: acc.unusualSessions.size,
      },
    };
  });

  const edges: MasterGraphEdge[] = keptEdgesAcc.map(acc => {
    const sourceNode = nodeMap.get(acc.source);
    const sourceOutgoing = sourceNode?.outgoingTransitions || 0;
    const percentageOfSourceOutgoing =
      sourceOutgoing > 0 ? Math.round((acc.transitionCount / sourceOutgoing) * 1000) / 10 : 0;

    const avgDurationMs =
      acc.durationCount > 0 ? Math.round(acc.durationSumMs / acc.durationCount) : 0;
    const minDurationMs = Number.isFinite(acc.minDurationMs) ? acc.minDurationMs : 0;

    const isSelfLoop = acc.source === acc.target;
    const isCycleEdge = isSelfLoop || edgePairKeys.has(`${acc.target}->${acc.source}`);

    // Edge thickness scales smoothly from 1.5px to 6px based on frequency
    const strokeWidth = Number((1.5 + (acc.transitionCount / maxEdgeCount) * 4.5).toFixed(2));

    return {
      id: acc.id,
      source: acc.source,
      target: acc.target,
      type: 'masterEdge',
      animated: acc.transitionCount >= Math.max(2, Math.ceil(maxEdgeCount * 0.5)),
      label: `${acc.transitionCount}x`,
      data: {
        id: acc.id,
        source: acc.source,
        target: acc.target,
        sourceLabel: acc.sourceLabel,
        targetLabel: acc.targetLabel,
        transitionCount: acc.transitionCount,
        uniqueSessions: acc.uniqueSessions.size,
        avgDurationMs,
        avgDurationText: formatDurationMs(avgDurationMs),
        minDurationMs,
        maxDurationMs: acc.maxDurationMs,
        percentageOfSourceOutgoing,
        strokeWidth,
        isSelfLoop,
        isCycleEdge,
        sampleSessionIds: acc.sampleSessionIds,
        unusualTransitionCount: acc.unusualTransitionCount,
      },
    };
  });

  const loopPatterns: MasterGraphLoopPattern[] = Array.from(loopPatternMap.values())
    .map(l => ({
      path: l.path,
      label: l.label,
      occurrences: l.occurrences,
      uniqueSessions: l.uniqueSessions.size,
    }))
    .sort((a, b) => b.occurrences - a.occurrences);

  // Summary highlights across all raw nodes
  const entrySorted = sortedNodesRaw
    .filter(n => n.entryCount > 0)
    .sort((a, b) => b.entryCount - a.entryCount);
  const exitSorted = sortedNodesRaw
    .filter(n => n.exitCount > 0)
    .sort((a, b) => b.exitCount - a.exitCount);

  const topEntryPage =
    entrySorted.length > 0
      ? { label: entrySorted[0].label, count: entrySorted[0].entryCount }
      : null;

  const topExitPage =
    exitSorted.length > 0
      ? {
          label: exitSorted[0].label,
          count: exitSorted[0].exitCount,
          exitRate:
            exitSorted[0].totalVisits > 0 ? exitSorted[0].exitCount / exitSorted[0].totalVisits : 0,
        }
      : null;

  return {
    nodes,
    edges,
    loopPatterns,
    summary: {
      totalSessions: globalSessions.size,
      totalTraces,
      totalEvents: totalEventsCount,
      totalTransitions: totalTransitionsCount,
      totalNodesRaw,
      displayedNodes: nodes.length,
      totalEdgesRaw,
      displayedEdges: edges.length,
      isTruncated,
      topEntryPage,
      topExitPage,
      loopPatternsCount: loopPatterns.length,
      availableDevices: Array.from(devicesSet).sort(),
      availableBrowsers: Array.from(browsersSet).sort(),
      availableEntryPages: Array.from(entryPagesFacet).sort(),
      availableExitPages: Array.from(exitPagesFacet).sort(),
    },
  };
}
