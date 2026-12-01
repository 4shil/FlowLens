'use client';

import { DASHBOARD_TEMPLATES } from '@/lib/studio/templates';
import type { DashboardTemplate } from '@/lib/studio/types';

export interface TemplateGalleryProps {
  activeTemplateId: string;
  onSelectTemplate: (template: DashboardTemplate) => void;
}

export function TemplateGallery({ activeTemplateId, onSelectTemplate }: TemplateGalleryProps) {
  return (
    <div
      data-test="studio-template-gallery"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
        gap: 14,
        width: '100%',
      }}
    >
      {DASHBOARD_TEMPLATES.map(tpl => {
        const isActive = tpl.id === activeTemplateId;
        return (
          <div
            key={tpl.id}
            data-test={`template-card-${tpl.id}`}
            className="fl-card"
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 12,
              borderColor: isActive ? 'var(--zen-primary)' : undefined,
              boxShadow: isActive ? '0 0 0 1px var(--zen-primary)' : undefined,
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 6,
                }}
              >
                <strong style={{ fontSize: 14, color: 'var(--zen-fg)' }}>{tpl.title}</strong>
                {tpl.badge && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: isActive
                        ? 'var(--fl-nav-active-bg)'
                        : 'var(--zen-surface-sunken)',
                      color: isActive ? 'var(--fl-nav-active-fg)' : 'var(--zen-fg-muted)',
                    }}
                  >
                    {tpl.badge}
                  </span>
                )}
              </div>
              <p
                style={{ margin: 0, fontSize: 12, color: 'var(--zen-fg-muted)', lineHeight: 1.45 }}
              >
                {tpl.description}
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 11, color: 'var(--zen-fg-muted)' }}>
                {tpl.widgets.length} {tpl.widgets.length === 1 ? 'widget' : 'widgets'}
              </span>
              <button
                type="button"
                data-test={`use-template-${tpl.id}`}
                onClick={() => onSelectTemplate(tpl)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--fl-border-subtle)',
                  background: isActive ? 'var(--zen-primary)' : 'var(--zen-surface-sunken)',
                  color: isActive ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {isActive ? 'Active Template' : 'Use Template'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
