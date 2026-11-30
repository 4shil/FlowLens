import type { SessionActivity } from './types';

export type NodeColorRole = 'entry' | 'page' | 'event' | 'repeated' | 'exit' | 'error';

export interface JourneyNodeData extends Record<string, unknown> {
  step: number;
  label: string;
  urlPath: string;
  urlQuery?: string;
  fullPath: string;
  eventName?: string;
  eventType: 'page' | 'event' | 'error';
  colorRole: NodeColorRole;
  colorHex: string;
  createdAt: string;
  formattedTime: string;
  durationMs: number;
  durationText: string;
  isEntry: boolean;
  isExit: boolean;
  isRepeated: boolean;
  isLoop: boolean;
  visitId: string;
  hostname: string;
  hasData: boolean;
}

export interface JourneyGraphNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: JourneyNodeData;
}

export interface JourneyGraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
  data?: {
    step: number;
    durationMs: number;
    durationText: string;
  };
}

export interface JourneySessionStats {
  totalEvents: number;
  pageCount: number;
  eventCount: number;
  errorCount: number;
  uniquePages: string[];
  uniquePageCount: number;
  observedDurationMs: number;
  observedDurationText: string;
  entryPage: string | null;
  lastPage: string | null;
  mostRevisitedPage: { path: string; count: number } | null;
  loopCount: number;
  averageTransitionTimeMs: number;
  averageTransitionTimeText: string;
}

export interface JourneyGraphResult {
  nodes: JourneyGraphNode[];
  edges: JourneyGraphEdge[];
  stats: JourneySessionStats;
}

const SENSITIVE_QUERY_PARAMS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'password',
  'pwd',
  'secret',
  'key',
  'api_key',
  'apikey',
  'auth',
  'code',
  'session',
  'session_id',
  'credit_card',
  'card',
  'cvv',
  'ssn',
  'email',
]);

/**
 * Sanitizes query parameters to prevent exposing passwords, tokens, or PII.
 */
export function sanitizeQueryString(queryString?: string | null): string {
  if (!queryString) {
    return '';
  }

  const raw = queryString.startsWith('?') ? queryString.slice(1) : queryString;
  if (!raw.trim()) {
    return '';
  }

  try {
    const params = new URLSearchParams(raw);
    const sanitized = new URLSearchParams();

    params.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_QUERY_PARAMS.has(lowerKey)) {
        sanitized.set(key, '[REDACTED]');
      } else {
        sanitized.set(key, value);
      }
    });

    const result = sanitized.toString();
    return result ? `?${result}` : '';
  } catch {
    return '';
  }
}

/**
 * Normalizes a URL path (cleans slashes and strips trailing slash except for root).
 */
export function normalizeUrlPath(path?: string | null): string {
  if (!path?.trim()) {
    return '/';
  }
  let clean = path.trim();
  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

/**
 * Formats a duration in milliseconds into a concise readable string.
 */
export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '0s';
  }
  const seconds = Math.floor(ms / 1000);
  if (seconds < 1) {
    return '< 1s';
  }
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes < 60) {
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

/**
 * Maps semantic color roles to designated Obsidian-inspired UI hex colors.
 */
export function getNodeColorHex(role: NodeColorRole): string {
  switch (role) {
    case 'entry':
      return '#22c55e'; // Green: Entry
    case 'page':
      return '#38bdf8'; // Blue: Page visit
    case 'event':
      return '#a855f7'; // Purple: Custom event
    case 'repeated':
      return '#f97316'; // Orange: Repeated visit
    case 'exit':
      return '#94a3b8'; // Gray: Last observed activity
    case 'error':
      return '#ef4444'; // Red: Recorded error
    default:
      return '#38bdf8';
  }
}

/**
 * Computes deterministic 2D coordinates for an ordered sequence of nodes.
 * Uses a multi-row horizontal snake/grid flow for compact visualization.
 */
export function calculateNodeLayout(
  index: number,
  _totalNodes: number,
  options?: {
    nodeWidth?: number;
    nodeHeight?: number;
    xGap?: number;
    yGap?: number;
    rowCapacity?: number;
  },
): { x: number; y: number } {
  const nodeWidth = options?.nodeWidth ?? 220;
  const nodeHeight = options?.nodeHeight ?? 90;
  const xGap = options?.xGap ?? 80;
  const yGap = options?.yGap ?? 80;
  const rowCapacity = options?.rowCapacity ?? 4;

  const rowIndex = Math.floor(index / rowCapacity);
  const colIndexInRow = index % rowCapacity;

  // Alternate left-to-right and right-to-left snake pattern for natural visual flow
  const isReverseRow = rowIndex % 2 === 1;
  const effectiveCol = isReverseRow ? rowCapacity - 1 - colIndexInRow : colIndexInRow;

  const x = effectiveCol * (nodeWidth + xGap);
  const y = rowIndex * (nodeHeight + yGap);

  return { x, y };
}

/**
 * Reconstructs an interactive journey graph from raw session activity events.
 */
export function reconstructSessionJourney(
  rawEvents: SessionActivity[],
  options?: {
    deduplicateJitterMs?: number;
    nodeWidth?: number;
    nodeHeight?: number;
    xGap?: number;
    yGap?: number;
    rowCapacity?: number;
  },
): JourneyGraphResult {
  const emptyStats: JourneySessionStats = {
    totalEvents: 0,
    pageCount: 0,
    eventCount: 0,
    errorCount: 0,
    uniquePages: [],
    uniquePageCount: 0,
    observedDurationMs: 0,
    observedDurationText: '0s',
    entryPage: null,
    lastPage: null,
    mostRevisitedPage: null,
    loopCount: 0,
    averageTransitionTimeMs: 0,
    averageTransitionTimeText: '0s',
  };

  if (!rawEvents || rawEvents.length === 0) {
    return { nodes: [], edges: [], stats: emptyStats };
  }

  // 1. Sort events chronologically ascending
  const sorted = [...rawEvents].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime();
    const timeB = new Date(b.createdAt).getTime();
    if (Number.isNaN(timeA) || Number.isNaN(timeB)) {
      return 0;
    }
    return timeA - timeB;
  });

  // 2. Filter duplicates within jitter window (default 250ms)
  const jitterMs = options?.deduplicateJitterMs ?? 250;
  const deduplicated: SessionActivity[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    if (deduplicated.length === 0) {
      deduplicated.push(current);
      continue;
    }
    const prev = deduplicated[deduplicated.length - 1];
    const prevTime = new Date(prev.createdAt).getTime();
    const currTime = new Date(current.createdAt).getTime();

    const isSamePath = normalizeUrlPath(prev.urlPath) === normalizeUrlPath(current.urlPath);
    const isSameEvent = (prev.eventName || '') === (current.eventName || '');
    const isCloseTime = Math.abs(currTime - prevTime) <= jitterMs;

    if (isSamePath && isSameEvent && isCloseTime) {
      // Skip redundant duplicate pulse
      continue;
    }
    deduplicated.push(current);
  }

  const eventCountTotal = deduplicated.length;
  if (eventCountTotal === 0) {
    return { nodes: [], edges: [], stats: emptyStats };
  }

  // 3. Track visit counts and loops
  const pageFrequency = new Map<string, number>();
  const pageHistory: string[] = [];
  let detectedLoops = 0;

  // Detect loops: A -> B -> ... -> A
  for (const item of deduplicated) {
    const pathKey = item.eventName ? `event:${item.eventName}` : normalizeUrlPath(item.urlPath);
    const lastIndex = pageHistory.lastIndexOf(pathKey);
    if (lastIndex !== -1 && lastIndex < pageHistory.length - 1) {
      detectedLoops++;
    }
    pageHistory.push(pathKey);
    pageFrequency.set(pathKey, (pageFrequency.get(pathKey) || 0) + 1);
  }

  let pageCount = 0;
  let customEventCount = 0;
  let errorCount = 0;
  const uniquePagesSet = new Set<string>();
  const transitionDeltas: number[] = [];

  const nodes: JourneyGraphNode[] = [];
  const edges: JourneyGraphEdge[] = [];

  // Track occurrences seen so far to flag repeated visits
  const seenPathsBefore = new Set<string>();

  for (let i = 0; i < eventCountTotal; i++) {
    const event = deduplicated[i];
    const stepNumber = i + 1;
    const isEntry = i === 0;
    const isExit = i === eventCountTotal - 1;

    const normalizedPath = normalizeUrlPath(event.urlPath);
    const sanitizedQuery = sanitizeQueryString(event.urlQuery);
    const fullPath = `${normalizedPath}${sanitizedQuery}`;

    const isCustomEvent = Boolean(event.eventType === 2 || event.eventName);
    const isError =
      event.eventName?.toLowerCase().includes('error') ||
      normalizedPath.includes('/500') ||
      normalizedPath.includes('/404') ||
      false;

    if (isError) {
      errorCount++;
    } else if (isCustomEvent) {
      customEventCount++;
    } else {
      pageCount++;
      uniquePagesSet.add(normalizedPath);
    }

    const pathIdentifier = isCustomEvent ? `event:${event.eventName}` : normalizedPath;
    const isRepeated = seenPathsBefore.has(pathIdentifier);
    seenPathsBefore.add(pathIdentifier);

    // Calculate duration to next step
    let deltaMs = 0;
    if (i < eventCountTotal - 1) {
      const nextEvent = deduplicated[i + 1];
      const curTime = new Date(event.createdAt).getTime();
      const nxtTime = new Date(nextEvent.createdAt).getTime();
      if (!Number.isNaN(curTime) && !Number.isNaN(nxtTime)) {
        deltaMs = Math.max(0, nxtTime - curTime);
        transitionDeltas.push(deltaMs);
      }
    }

    // Determine color role strictly adhering to spec:
    // Green: Entry. Blue: Page visit. Purple: Custom event. Orange: Repeated visit. Gray: Last observed activity. Red: Error.
    let colorRole: NodeColorRole = 'page';
    if (isError) {
      colorRole = 'error';
    } else if (isEntry) {
      colorRole = 'entry';
    } else if (isExit) {
      colorRole = 'exit';
    } else if (isRepeated) {
      colorRole = 'repeated';
    } else if (isCustomEvent) {
      colorRole = 'event';
    }

    const colorHex = getNodeColorHex(colorRole);
    const label = event.eventName ? event.eventName : normalizedPath;
    const dateObj = new Date(event.createdAt);
    const formattedTime = !Number.isNaN(dateObj.getTime())
      ? dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '';

    const position = calculateNodeLayout(i, eventCountTotal, options);
    const nodeId = `step-${stepNumber}`;

    const nodeData: JourneyNodeData = {
      step: stepNumber,
      label,
      urlPath: normalizedPath,
      urlQuery: sanitizedQuery,
      fullPath,
      eventName: event.eventName || undefined,
      eventType: isError ? 'error' : isCustomEvent ? 'event' : 'page',
      colorRole,
      colorHex,
      createdAt: dateObj.toISOString(),
      formattedTime,
      durationMs: deltaMs,
      durationText: formatDurationMs(deltaMs),
      isEntry,
      isExit,
      isRepeated,
      isLoop: (pageFrequency.get(pathIdentifier) || 0) > 1,
      visitId: event.visitId,
      hostname: event.hostname,
      hasData: Boolean(event.hasData),
    };

    nodes.push({
      id: nodeId,
      type: 'journeyNode',
      position,
      data: nodeData,
    });

    // Create edge to next node
    if (i < eventCountTotal - 1) {
      const targetId = `step-${stepNumber + 1}`;
      edges.push({
        id: `e-${nodeId}-${targetId}`,
        source: nodeId,
        target: targetId,
        label: formatDurationMs(deltaMs),
        animated: false,
        data: {
          step: stepNumber,
          durationMs: deltaMs,
          durationText: formatDurationMs(deltaMs),
        },
      });
    }
  }

  // Calculate statistics
  const firstTime = new Date(deduplicated[0].createdAt).getTime();
  const lastTime = new Date(deduplicated[eventCountTotal - 1].createdAt).getTime();
  const totalObservedDurationMs =
    !Number.isNaN(firstTime) && !Number.isNaN(lastTime) ? Math.max(0, lastTime - firstTime) : 0;

  let mostRevisitedPage: { path: string; count: number } | null = null;
  pageFrequency.forEach((count, key) => {
    if (count > 1 && !key.startsWith('event:')) {
      if (!mostRevisitedPage || count > mostRevisitedPage.count) {
        mostRevisitedPage = { path: key, count };
      }
    }
  });

  const avgTransitionMs =
    transitionDeltas.length > 0
      ? Math.round(transitionDeltas.reduce((acc, cur) => acc + cur, 0) / transitionDeltas.length)
      : 0;

  const stats: JourneySessionStats = {
    totalEvents: eventCountTotal,
    pageCount,
    eventCount: customEventCount,
    errorCount,
    uniquePages: Array.from(uniquePagesSet),
    uniquePageCount: uniquePagesSet.size,
    observedDurationMs: totalObservedDurationMs,
    observedDurationText: formatDurationMs(totalObservedDurationMs),
    entryPage: normalizeUrlPath(deduplicated[0].urlPath),
    lastPage: normalizeUrlPath(deduplicated[eventCountTotal - 1].urlPath),
    mostRevisitedPage,
    loopCount: detectedLoops,
    averageTransitionTimeMs: avgTransitionMs,
    averageTransitionTimeText: formatDurationMs(avgTransitionMs),
  };

  return { nodes, edges, stats };
}
