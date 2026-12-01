'use client';

import { useEffect, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { useUserWebsitesQuery } from '@/components/hooks';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import { DASHBOARD_TEMPLATES, getDashboardTemplate } from '@/lib/studio/templates';
import type { DashboardTemplate, WidgetInstance } from '@/lib/studio/types';
import { BentoGrid } from './BentoGrid';
import { TemplateGallery } from './TemplateGallery';
import { WidgetRenderer } from './widgets/WidgetRenderer';

const STORAGE_TEMPLATE_KEY = 'flowlens_studio_template_id';
const STORAGE_WEBSITE_KEY = 'flowlens_studio_website_id';

export function StudioDashboard({ editing = false }: { editing?: boolean }) {
  const { data: websitesRes, isLoading: websitesLoading } = useUserWebsitesQuery(
    {},
    { pageSize: 50 },
  );
  const websites: Array<{ id: string; name: string; domain?: string }> = websitesRes?.data || [];

  const [templateId, setTemplateId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_TEMPLATE_KEY) || 'executive-overview';
    }
    return 'executive-overview';
  });

  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_WEBSITE_KEY) || '';
    }
    return '';
  });

  useEffect(() => {
    if (
      websites.length > 0 &&
      (!selectedWebsiteId || !websites.some(w => w.id === selectedWebsiteId))
    ) {
      const demo = websites.find(w => w.name.includes('FlowLens Demo Store')) || websites[0];
      setSelectedWebsiteId(demo.id);
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_WEBSITE_KEY, demo.id);
      }
    }
  }, [websites, selectedWebsiteId]);

  const activeTemplate = getDashboardTemplate(templateId);
  const widgets: WidgetInstance[] = activeTemplate.widgets;

  const handleSelectTemplate = (tpl: DashboardTemplate) => {
    setTemplateId(tpl.id);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_TEMPLATE_KEY, tpl.id);
    }
  };

  const handleWebsiteChange = (id: string) => {
    setSelectedWebsiteId(id);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_WEBSITE_KEY, id);
    }
  };

  return (
    <div
      data-test="flowlens-studio-dashboard"
      style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%' }}
    >
      {/* Studio Toolbar */}
      <div
        className="fl-card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--zen-fg)' }}>
            {activeTemplate.title}
          </div>
          <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
            {activeTemplate.description}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {websites.length > 0 && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span style={{ color: 'var(--zen-fg-muted)' }}>Website:</span>
              <select
                aria-label="Select website for dashboard"
                data-test="studio-website-select"
                value={selectedWebsiteId}
                onChange={e => handleWebsiteChange(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--fl-border-subtle)',
                  background: 'var(--zen-surface)',
                  color: 'var(--zen-fg)',
                  fontSize: 12,
                }}
              >
                {websites.map(w => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ color: 'var(--zen-fg-muted)' }}>Template:</span>
            <select
              aria-label="Select dashboard template"
              data-test="studio-template-select"
              value={templateId}
              onChange={e => handleSelectTemplate(getDashboardTemplate(e.target.value))}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--fl-border-subtle)',
                background: 'var(--zen-surface)',
                color: 'var(--zen-fg)',
                fontSize: 12,
              }}
            >
              {DASHBOARD_TEMPLATES.map(t => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>

          {selectedWebsiteId && <WebsiteDateFilter websiteId={selectedWebsiteId} />}
        </div>
      </div>

      {/* Template Gallery in Edit mode */}
      {editing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--zen-fg)' }}>
            Dashboard Templates
          </div>
          <TemplateGallery activeTemplateId={templateId} onSelectTemplate={handleSelectTemplate} />
        </div>
      )}

      {/* Bento Grid */}
      {websitesLoading ? (
        <div className="fl-skeleton" style={{ width: '100%', height: 220 }} />
      ) : !selectedWebsiteId ? (
        <Empty message="Register a website in Websites to populate FlowLens Studio widgets." />
      ) : widgets.length === 0 ? (
        <Empty message="Blank Custom Dashboard selected. Switch templates or customize widgets in Phase 6.4." />
      ) : (
        <BentoGrid
          widgets={widgets}
          renderWidget={widget => (
            <WidgetRenderer key={widget.id} websiteId={selectedWebsiteId} widget={widget} />
          )}
        />
      )}
    </div>
  );
}
