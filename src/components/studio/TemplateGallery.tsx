'use client';

import { DASHBOARD_TEMPLATES } from '@/lib/studio/templates';
import type { DashboardTemplate } from '@/lib/studio/types';

export interface TemplateGalleryProps {
  activeTemplateId: string;
  onSelectTemplate: (template: DashboardTemplate) => void;
}

function TemplateThumbnail({
  pattern,
  isActive,
}: {
  pattern?: DashboardTemplate['previewPattern'];
  isActive: boolean;
}) {
  const accent = isActive ? '#3b82f6' : '#64748b';
  const blockFill = isActive ? 'rgba(59, 130, 246, 0.14)' : 'rgba(148, 163, 184, 0.16)';

  return (
    <svg
      viewBox="0 0 160 56"
      role="img"
      aria-hidden="true"
      style={{
        width: '100%',
        height: 54,
        borderRadius: 8,
        background: 'var(--zen-surface-sunken)',
        border: '1px solid var(--fl-border-subtle)',
      }}
    >
      {pattern === 'overview' && (
        <>
          <rect x="6" y="6" width="148" height="9" rx="3" fill={blockFill} />
          <rect x="6" y="19" width="72" height="22" rx="4" fill={accent} opacity="0.22" />
          <rect x="82" y="19" width="72" height="22" rx="4" fill={accent} opacity="0.16" />
          <rect x="6" y="44" width="46" height="7" rx="2" fill={blockFill} />
          <rect x="57" y="44" width="46" height="7" rx="2" fill={blockFill} />
          <rect x="108" y="44" width="46" height="7" rx="2" fill={blockFill} />
        </>
      )}
      {pattern === 'flow' && (
        <>
          <rect x="6" y="6" width="148" height="24" rx="4" fill={accent} opacity="0.2" />
          <path d="M22 14 C60 14, 100 22, 138 22" stroke={accent} strokeWidth="2.5" fill="none" />
          <rect x="6" y="34" width="72" height="16" rx="4" fill={blockFill} />
          <rect x="82" y="34" width="72" height="16" rx="4" fill={blockFill} />
        </>
      )}
      {pattern === 'visitors' && (
        <>
          <rect x="6" y="6" width="110" height="12" rx="3" fill={blockFill} />
          <circle cx="136" cy="12" r="7" fill={accent} opacity="0.24" />
          <rect x="6" y="22" width="110" height="28" rx="4" fill={blockFill} />
          <rect x="120" y="22" width="34" height="28" rx="4" fill={accent} opacity="0.18" />
        </>
      )}
      {pattern === 'behavior' && (
        <>
          <rect x="6" y="6" width="72" height="20" rx="4" fill={accent} opacity="0.22" />
          <rect x="82" y="6" width="72" height="20" rx="4" fill={blockFill} />
          <rect x="6" y="30" width="110" height="20" rx="4" fill={blockFill} />
          <rect x="120" y="30" width="34" height="20" rx="4" fill={accent} opacity="0.16" />
        </>
      )}
      {pattern === 'audience' && (
        <>
          <rect x="6" y="6" width="148" height="26" rx="4" fill={accent} opacity="0.22" />
          <rect x="6" y="36" width="34" height="14" rx="3" fill={blockFill} />
          <rect x="44" y="36" width="34" height="14" rx="3" fill={blockFill} />
          <rect x="82" y="36" width="72" height="14" rx="3" fill={blockFill} />
        </>
      )}
      {pattern === 'ml' && (
        <>
          <rect x="6" y="6" width="148" height="12" rx="3" fill={accent} opacity="0.25" />
          <rect x="6" y="22" width="72" height="13" rx="3" fill={blockFill} />
          <rect x="82" y="22" width="72" height="13" rx="3" fill={blockFill} />
          <rect x="6" y="38" width="72" height="12" rx="3" fill={blockFill} />
          <rect x="82" y="38" width="72" height="12" rx="3" fill={blockFill} />
        </>
      )}
      {pattern === 'live' && (
        <>
          <rect x="6" y="6" width="72" height="22" rx="4" fill={accent} opacity="0.2" />
          <rect x="82" y="6" width="72" height="22" rx="4" fill={blockFill} />
          <rect x="6" y="32" width="72" height="18" rx="4" fill={blockFill} />
          <rect x="82" y="32" width="72" height="18" rx="4" fill={blockFill} />
        </>
      )}
      {pattern === 'blank' && (
        <rect
          x="10"
          y="10"
          width="140"
          height="36"
          rx="6"
          fill="none"
          stroke={accent}
          strokeDasharray="4 4"
          opacity="0.45"
        />
      )}
    </svg>
  );
}

export function TemplateGallery({ activeTemplateId, onSelectTemplate }: TemplateGalleryProps) {
  return (
    <div
      data-test="studio-template-gallery"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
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
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 10,
              borderColor: isActive ? 'var(--zen-primary)' : undefined,
              boxShadow: isActive ? '0 0 0 1px var(--zen-primary)' : undefined,
            }}
          >
            <TemplateThumbnail pattern={tpl.previewPattern} isActive={isActive} />

            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 4,
                }}
              >
                <strong style={{ fontSize: 13.5, color: 'var(--zen-fg)' }}>{tpl.title}</strong>
                {tpl.badge && (
                  <span
                    style={{
                      fontSize: 10.5,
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
                style={{ margin: 0, fontSize: 11.5, color: 'var(--zen-fg-muted)', lineHeight: 1.4 }}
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
                  padding: '5px 11px',
                  borderRadius: 8,
                  border: '1px solid var(--fl-border-subtle)',
                  background: isActive ? 'var(--zen-primary)' : 'var(--zen-surface-sunken)',
                  color: isActive ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {isActive ? 'Active' : 'Use Template'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
