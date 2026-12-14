'use client';

import { useState } from 'react';
import Link from '@/components/common/Link';
import { useApi } from '@/components/hooks';
import { Sparkles } from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';

interface ExplanationResult {
  mode: 'llm' | 'deterministic';
  modelId: string;
  facts: string;
  predictionSummary: string;
  interpretation: string;
  recommendations: string[];
  notice?: string;
}

export function ExplainWithAiPanel({
  websiteId,
  contextType,
  title,
  data,
  compact = false,
}: {
  websiteId: string;
  contextType:
    | 'anomaly'
    | 'cluster'
    | 'navigation'
    | 'friction'
    | 'conversion'
    | 'forecast'
    | 'model_health'
    | 'session';
  title?: string;
  data: Record<string, any>;
  compact?: boolean;
}) {
  const { post } = useApi();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExplanationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExplain = async () => {
    setLoading(true);
    setError(null);
    try {
      const res: any = await post(`/websites/${websiteId}/ai/explain`, {
        contextType,
        title,
        data,
      });
      if (res?.explanation) {
        setResult(res.explanation);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to explain selection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={styles.actionBtn}
          onClick={handleExplain}
          disabled={loading}
          data-test={`explain-with-ai-${contextType}`}
        >
          <Sparkles size={13} />
          <span>{loading ? 'Explaining...' : 'Explain with AI'}</span>
        </button>
        {result && (
          <Link href={`/websites/${websiteId}/ai/ask`} style={{ fontSize: 12 }}>
            Follow up in Ask FlowLens &rarr;
          </Link>
        )}
      </div>

      {error && <div style={{ fontSize: 12, color: '#ef4444' }}>{error}</div>}

      {result && (
        <div
          data-test={`ai-explanation-box-${contextType}`}
          style={{
            padding: compact ? 10 : 12,
            borderRadius: 10,
            background: 'var(--zen-surface-sunken)',
            borderLeft: '3px solid var(--zen-primary)',
            fontSize: 12.5,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--zen-fg-muted)' }}>
            <strong>{title || `AI Explanation (${contextType})`}</strong>
            <span>{result.mode === 'llm' ? `LLM: ${result.modelId}` : 'Deterministic Fallback'}</span>
          </div>
          <div>
            <strong>Measured Facts:</strong> {result.facts}
          </div>
          <div>
            <strong>Model Predictions:</strong> {result.predictionSummary}
          </div>
          <div>
            <strong>Interpretation:</strong> {result.interpretation}
          </div>
          {result.recommendations?.length > 0 && (
            <div>
              <strong>Suggested Actions:</strong> {result.recommendations.join(' · ')}
            </div>
          )}
          {result.notice && (
            <div className={styles.kpiSub} style={{ fontStyle: 'italic' }}>
              {result.notice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
