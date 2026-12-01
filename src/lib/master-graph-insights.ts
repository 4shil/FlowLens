import { formatDurationMs } from './journey-engine';
import type { MasterGraphResult } from './master-graph-engine';

export type InsightCategory = 'entry' | 'traffic' | 'path' | 'exit' | 'loop' | 'timing' | 'rare';

export interface BehavioralInsight {
  id: string;
  category: InsightCategory;
  title: string;
  description: string;
  evidence: string;
  relatedNodeId?: string;
  relatedEdgeId?: string;
}

/**
 * Generates deterministic, explainable statistical insights from an aggregated Master Graph.
 * Avoids causal overclaims (never equates exits with abandonment or long dwell times with poor performance).
 */
export function generateMasterGraphInsights(graph: MasterGraphResult): BehavioralInsight[] {
  const { nodes, edges, loopPatterns, summary } = graph;
  if (!nodes || nodes.length === 0 || summary.totalEvents === 0) {
    return [];
  }

  const insights: BehavioralInsight[] = [];

  // 1. Most visited page
  const pageNodes = nodes.filter(n => n.data.kind === 'page');
  const sortedByVisits = [...(pageNodes.length > 0 ? pageNodes : nodes)].sort(
    (a, b) => b.data.totalVisits - a.data.totalVisits,
  );
  if (sortedByVisits.length > 0) {
    const top = sortedByVisits[0];
    const share =
      summary.totalEvents > 0
        ? Math.round((top.data.totalVisits / summary.totalEvents) * 1000) / 10
        : 0;
    insights.push({
      id: 'most-visited-page',
      category: 'traffic',
      title: `Highest Traffic Node: ${top.data.label}`,
      description: `${top.data.label} recorded the highest visit volume across observed traces in this timeframe.`,
      evidence: `${top.data.totalVisits} visits (${share}% of events) across ${top.data.uniqueVisitors} unique session(s)`,
      relatedNodeId: top.id,
    });
  }

  // 2. Common entry and exit points
  if (summary.topEntryPage) {
    const entryPct =
      summary.totalTraces > 0
        ? Math.round((summary.topEntryPage.count / summary.totalTraces) * 1000) / 10
        : 0;
    const entryNode = nodes.find(n => n.data.label === summary.topEntryPage?.label);
    insights.push({
      id: 'common-entry',
      category: 'entry',
      title: `Primary Entry Point: ${summary.topEntryPage.label}`,
      description: `Most recorded navigation traces began on ${summary.topEntryPage.label}.`,
      evidence: `${summary.topEntryPage.count} of ${summary.totalTraces} trace(s) entered here (${entryPct}%)`,
      relatedNodeId: entryNode?.id,
    });
  }

  // 3. Most common navigation path
  const sortedEdgesByCount = [...edges].sort(
    (a, b) => b.data.transitionCount - a.data.transitionCount,
  );
  if (sortedEdgesByCount.length > 0) {
    const topEdge = sortedEdgesByCount[0];
    insights.push({
      id: 'common-path',
      category: 'path',
      title: `Dominant Transition: ${topEdge.data.sourceLabel} → ${topEdge.data.targetLabel}`,
      description: `Visitors transitioned most frequently from ${topEdge.data.sourceLabel} directly to ${topEdge.data.targetLabel}.`,
      evidence: `${topEdge.data.transitionCount} transition(s) across ${topEdge.data.uniqueSessions} session(s) (${topEdge.data.percentageOfSourceOutgoing}% of outgoing traffic from ${topEdge.data.sourceLabel})`,
      relatedEdgeId: topEdge.id,
      relatedNodeId: topEdge.source,
    });
  }

  // 4. Pages with high observed exit rates (neutral factual phrasing)
  const highExitNodes = [...nodes]
    .filter(n => n.data.exitCount > 0 && n.data.observedExitRate >= 0.5)
    .sort((a, b) => {
      if (b.data.exitCount !== a.data.exitCount) return b.data.exitCount - a.data.exitCount;
      return b.data.observedExitRate - a.data.observedExitRate;
    });

  if (highExitNodes.length > 0) {
    const topExit = highExitNodes[0];
    const ratePct = Math.round(topExit.data.observedExitRate * 1000) / 10;
    insights.push({
      id: 'high-exit-rate',
      category: 'exit',
      title: `High Last-Observed Share: ${topExit.data.label}`,
      description: `${topExit.data.label} served as the final recorded step for at least half of visits reaching it. This measures where telemetry ended rather than user intent or abandonment.`,
      evidence: `${topExit.data.exitCount} last-observed exit(s) out of ${topExit.data.totalVisits} visit(s) (${ratePct}% observed exit rate)`,
      relatedNodeId: topExit.id,
    });
  } else if (summary.topExitPage) {
    const ratePct = Math.round(summary.topExitPage.exitRate * 1000) / 10;
    const exitNode = nodes.find(n => n.data.label === summary.topExitPage?.label);
    insights.push({
      id: 'common-exit',
      category: 'exit',
      title: `Most Frequent Exit Node: ${summary.topExitPage.label}`,
      description: `${summary.topExitPage.label} was the most common final recorded step across sessions.`,
      evidence: `${summary.topExitPage.count} exit(s) (${ratePct}% of visits to this node)`,
      relatedNodeId: exitNode?.id,
    });
  }

  // 5. Frequently repeated navigation loops
  if (loopPatterns.length > 0) {
    const topLoop = loopPatterns[0];
    insights.push({
      id: 'repeated-loop',
      category: 'loop',
      title: `Repeated Navigation Loop: ${topLoop.label}`,
      description: `Visitors repeatedly cycled through ${topLoop.path.join(' → ')} within the same visit.`,
      evidence: `${topLoop.occurrences} loop occurrence(s) observed across ${topLoop.uniqueSessions} session(s)`,
    });
  }

  // 6. Slow observed transitions (neutral phrasing — longer inter-event interval)
  const edgesWithTiming = edges.filter(e => e.data.avgDurationMs > 0);
  if (edgesWithTiming.length > 0) {
    const slowest = [...edgesWithTiming].sort(
      (a, b) => b.data.avgDurationMs - a.data.avgDurationMs,
    )[0];
    insights.push({
      id: 'slow-transition',
      category: 'timing',
      title: `Longest Observed Interval: ${slowest.data.sourceLabel} → ${slowest.data.targetLabel}`,
      description: `The average elapsed time between events on this edge is ${formatDurationMs(slowest.data.avgDurationMs)}. Longer intervals often reflect reading time or idle tabs rather than latency.`,
      evidence: `Mean ${slowest.data.avgDurationText} (range ${formatDurationMs(slowest.data.minDurationMs)}–${formatDurationMs(slowest.data.maxDurationMs)}) over ${slowest.data.transitionCount} transition(s)`,
      relatedEdgeId: slowest.id,
    });
  }

  // 7. Rare navigation paths
  const rareEdges = edges.filter(e => e.data.transitionCount === 1);
  if (rareEdges.length > 0 && edges.length > rareEdges.length) {
    const pct = Math.round((rareEdges.length / edges.length) * 1000) / 10;
    const sampleRare = rareEdges[0];
    insights.push({
      id: 'rare-paths',
      category: 'rare',
      title: `Rare Single-Occurrence Transitions (${rareEdges.length} paths)`,
      description: `${rareEdges.length} of ${edges.length} displayed edges (${pct}%) were observed only once (e.g., ${sampleRare.data.sourceLabel} → ${sampleRare.data.targetLabel}).`,
      evidence: `${rareEdges.length} edge(s) with frequency = 1`,
      relatedEdgeId: sampleRare.id,
    });
  }

  return insights;
}
