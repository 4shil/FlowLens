'use client';

import { useMemo, useState } from 'react';
import { ArrowRight } from '@/components/icons';

export interface MarkovTransitionItem {
  target_node: string;
  target_label: string;
  count: number;
  probability: number;
  empirical_share: number;
}

export function PredictiveNavigationTree({
  transitionProbs,
  topNodes,
  initialNode,
}: {
  transitionProbs: Record<string, MarkovTransitionItem[]>;
  topNodes: Array<{ node_id: string; label: string; visits: number }>;
  initialNode?: string;
}) {
  const availableNodes = useMemo(() => {
    if (topNodes.length > 0) return topNodes;
    return Object.keys(transitionProbs).map(node_id => ({
      node_id,
      label: node_id.replace(/^(page:|event:|error:)/, ''),
      visits: (transitionProbs[node_id] || []).reduce((acc, item) => acc + item.count, 0),
    }));
  }, [topNodes, transitionProbs]);

  const [rootNode, setRootNode] = useState<string>(
    () => initialNode || availableNodes[0]?.node_id || '',
  );

  const effectiveRoot = transitionProbs[rootNode] ? rootNode : availableNodes[0]?.node_id || '';
  const level1 = (transitionProbs[effectiveRoot] || []).slice(0, 4);

  if (!effectiveRoot) {
    return (
      <div
        style={{ padding: 24, textAlign: 'center', color: 'var(--zen-fg-muted)', fontSize: 12 }}
        data-test="predictive-tree-empty"
      >
        Train the Markov Chain model to explore multi-step predicted navigation paths.
      </div>
    );
  }

  const rootLabel =
    availableNodes.find(n => n.node_id === effectiveRoot)?.label ||
    effectiveRoot.replace(/^(page:|event:|error:)/, '');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} data-test="predictive-navigation-tree">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <label htmlFor="markov-root-select" style={{ fontSize: 12, fontWeight: 600 }}>
          Starting Page / Event:
        </label>
        <select
          id="markov-root-select"
          value={effectiveRoot}
          onChange={e => setRootNode(e.target.value)}
          style={{
            background: 'var(--zen-surface-sunken)',
            border: '1px solid var(--fl-border-subtle, var(--zen-border))',
            color: 'var(--zen-fg)',
            borderRadius: 8,
            padding: '6px 10px',
            fontSize: 12,
          }}
        >
          {availableNodes.map(node => (
            <option key={node.node_id} value={node.node_id}>
              {node.label} ({node.visits} visits)
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(150px, 0.8fr) minmax(0, 1.2fr) minmax(0, 1.3fr)',
          gap: 12,
          alignItems: 'stretch',
        }}
      >
        {/* Root Node */}
        <div
          style={{
            border: '2px solid var(--zen-primary)',
            borderRadius: 10,
            padding: 12,
            background: 'var(--zen-surface-sunken)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 4,
          }}
        >
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--zen-primary)' }}>
            Current Node
          </span>
          <strong style={{ fontSize: 13, wordBreak: 'break-word' }}>{rootLabel}</strong>
        </div>

        {/* Depth 1 Branches */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {level1.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
              Terminal node (no outgoing transitions).
            </div>
          ) : (
            level1.map(item => (
              <button
                key={item.target_node}
                type="button"
                onClick={() => transitionProbs[item.target_node] && setRootNode(item.target_node)}
                style={{
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--fl-border-subtle, var(--zen-border))',
                  background: 'var(--zen-surface)',
                  color: 'var(--zen-fg)',
                  cursor: transitionProbs[item.target_node] ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600 }}>
                  <ArrowRight size={12} color="#10b981" />
                  {item.target_label}
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981', whiteSpace: 'nowrap' }}>
                  {(item.probability * 100).toFixed(1)}% ({item.count}x)
                </span>
              </button>
            ))
          )}
        </div>

        {/* Depth 2 Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {level1.map(l1 => {
            const sub = (transitionProbs[l1.target_node] || []).slice(0, 2);
            return (
              <div
                key={`sub-${l1.target_node}`}
                style={{
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: '1px dashed var(--fl-border-subtle, var(--zen-border))',
                  background: 'var(--zen-surface-sunken)',
                  fontSize: 11,
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 3 }}>After {l1.target_label}:</div>
                {sub.length === 0 ? (
                  <span style={{ color: 'var(--zen-fg-muted)' }}>Likely session end</span>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {sub.map(l2 => (
                      <span
                        key={l2.target_node}
                        style={{
                          background: 'var(--zen-surface)',
                          border: '1px solid var(--zen-border)',
                          borderRadius: 6,
                          padding: '2px 6px',
                        }}
                      >
                        {l2.target_label} ({(l2.probability * 100).toFixed(0)}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
