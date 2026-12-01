'use client';

import type { WidgetType } from '@/lib/studio/types';
import { ALL_WIDGET_TYPES, getWidgetDefinition } from '@/lib/studio/widget-registry';

export function WidgetPicker({ onAddWidget }: { onAddWidget: (type: WidgetType) => void }) {
  return (
    <div
      data-test="studio-widget-picker"
      className="fl-card"
      style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 13, color: 'var(--zen-fg)' }}>
          Add Widget ({ALL_WIDGET_TYPES.length} available)
        </strong>
        <span style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
          Click any widget to append it to your bento grid
        </span>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
          gap: 10,
        }}
      >
        {ALL_WIDGET_TYPES.map(type => {
          const def = getWidgetDefinition(type);
          return (
            <button
              key={type}
              type="button"
              data-test={`add-widget-${type}`}
              onClick={() => onAddWidget(type)}
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--fl-border-subtle)',
                background: 'var(--zen-surface-sunken)',
                color: 'var(--zen-fg)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>{def.label}</span>
              <span style={{ fontSize: 11, color: 'var(--zen-fg-muted)', lineHeight: 1.35 }}>
                {def.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
