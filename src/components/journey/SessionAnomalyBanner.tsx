import type React from 'react';
import { Check, Cpu, ShieldAlert } from '@/components/icons';
import type { StoredSessionAnomalyRecord } from '@/queries/sql/anomalies/sessionAnomalies';

export interface SessionAnomalyBannerProps {
  anomaly: StoredSessionAnomalyRecord | null | undefined;
}

export const SessionAnomalyBanner: React.FC<SessionAnomalyBannerProps> = ({ anomaly }) => {
  if (!anomaly) {
    return null;
  }

  const isUnusual = anomaly.classification === 'unusual';
  const accent = isUnusual ? '#f97316' : '#22c55e';
  const bg = isUnusual ? 'rgba(249, 115, 22, 0.12)' : 'rgba(34, 197, 94, 0.1)';
  const border = isUnusual ? 'rgba(249, 115, 22, 0.38)' : 'rgba(34, 197, 94, 0.35)';

  return (
    <div
      style={{
        background: bg,
        border: `1px solid ${border}`,
        borderRadius: 8,
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        fontSize: 12,
      }}
      data-test="session-anomaly-banner"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          {isUnusual ? (
            <ShieldAlert size={16} color={accent} />
          ) : (
            <Check size={16} color={accent} />
          )}
          <span style={{ color: 'var(--zen-fg)' }}>
            ML Session Classification:{' '}
            <strong style={{ color: accent, textTransform: 'uppercase' }}>
              {anomaly.classification}
            </strong>
          </span>
          <span
            style={{
              background: 'var(--zen-surface)',
              border: '1px solid var(--zen-border)',
              borderRadius: 4,
              padding: '2px 7px',
              fontSize: 11,
              fontWeight: 700,
              color: accent,
            }}
          >
            Score: {anomaly.anomalyScore.toFixed(3)}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 11,
            color: 'var(--zen-fg-muted)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Cpu size={12} /> {anomaly.modelVersion}
          </span>
          <span>Analyzed: {new Date(anomaly.analyzedAt).toLocaleString()}</span>
        </div>
      </div>

      {anomaly.observations.length > 0 && (
        <ul
          style={{
            margin: 0,
            paddingLeft: 18,
            color: 'var(--zen-fg-muted)',
            lineHeight: 1.45,
          }}
        >
          {anomaly.observations.map(obs => (
            <li key={obs}>{obs}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
