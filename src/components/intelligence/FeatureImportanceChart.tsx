'use client';

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  importance: number;
}

export function FeatureImportanceChart({
  items,
  limit = 10,
}: {
  items: FeatureImportanceItem[];
  limit?: number;
}) {
  const top = (items || []).slice(0, limit);
  if (!top.length) {
    return (
      <div
        style={{ padding: 20, textAlign: 'center', color: 'var(--zen-fg-muted)', fontSize: 12 }}
        data-test="feature-importance-empty"
      >
        Train the Random Forest conversion model to inspect pre-conversion feature importances.
      </div>
    );
  }

  const maxImp = Math.max(0.01, ...top.map(i => i.importance));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-test="feature-importance-chart">
      {top.map(item => {
        const pct = Math.max(2, Math.round((item.importance / maxImp) * 100));
        return (
          <div key={item.feature} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ fontWeight: 500, color: 'var(--zen-fg)' }}>{item.label}</span>
              <span style={{ fontFamily: 'monospace', color: 'var(--zen-fg-muted)' }}>
                {(item.importance * 100).toFixed(1)}%
              </span>
            </div>
            <div
              style={{
                height: 7,
                borderRadius: 999,
                background: 'var(--zen-surface-sunken)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: '#2563eb',
                  borderRadius: 999,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
