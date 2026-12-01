import type React from 'react';
import { Activity, Clock, Eye, LogIn, LogOut, Repeat, Route, Sparkles } from '@/components/icons';
import type { BehavioralInsight, InsightCategory } from '@/lib/master-graph-insights';
import styles from './MasterGraph.module.css';

export interface MasterGraphInsightsCardProps {
  insights: BehavioralInsight[];
  onSelectInsight?: (insight: BehavioralInsight) => void;
}

function getCategoryBadge(category: InsightCategory): {
  label: string;
  color: string;
  icon: React.ReactNode;
} {
  switch (category) {
    case 'entry':
      return { label: 'Entry', color: '#22c55e', icon: <LogIn size={12} /> };
    case 'traffic':
      return { label: 'Traffic', color: '#38bdf8', icon: <Eye size={12} /> };
    case 'path':
      return { label: 'Top Path', color: '#38bdf8', icon: <Route size={12} /> };
    case 'exit':
      return { label: 'Observed Exit', color: '#f97316', icon: <LogOut size={12} /> };
    case 'loop':
      return { label: 'Loop', color: '#f97316', icon: <Repeat size={12} /> };
    case 'timing':
      return { label: 'Timing', color: '#a855f7', icon: <Clock size={12} /> };
    case 'rare':
      return { label: 'Rare Path', color: '#94a3b8', icon: <Activity size={12} /> };
  }
}

export const MasterGraphInsightsCard: React.FC<MasterGraphInsightsCardProps> = ({
  insights,
  onSelectInsight,
}) => {
  if (!insights || insights.length === 0) {
    return null;
  }

  return (
    <div className={styles.insightsCard} data-test="master-graph-insights-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 600,
            fontSize: 14,
            color: 'var(--zen-fg)',
          }}
        >
          <Sparkles size={16} color="#38bdf8" />
          <span>Automated Behavioral Insights (Statistical Summary)</span>
        </div>
        <span style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
          {insights.length} finding(s) backed by observed metrics
        </span>
      </div>

      <div className={styles.insightsGrid}>
        {insights.map(insight => {
          const badge = getCategoryBadge(insight.category);
          return (
            <div
              key={insight.id}
              className={styles.insightItem}
              onClick={() => onSelectInsight?.(insight)}
              role="button"
              tabIndex={0}
              onKeyDown={e => e.key === 'Enter' && onSelectInsight?.(insight)}
              data-test={`insight-card-${insight.id}`}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 10,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    color: badge.color,
                    background: `${badge.color}20`,
                    border: `1px solid ${badge.color}45`,
                    padding: '2px 7px',
                    borderRadius: 4,
                  }}
                >
                  {badge.icon}
                  {badge.label}
                </span>
              </div>

              <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--zen-fg)' }}>
                {insight.title}
              </div>

              <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)', lineHeight: 1.45 }}>
                {insight.description}
              </div>

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: 6,
                  borderTop: '1px solid var(--zen-border, rgba(255, 255, 255, 0.06))',
                  fontSize: 11,
                  color: '#38bdf8',
                  fontWeight: 500,
                }}
              >
                Evidence: {insight.evidence}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
