'use client';

import { useEffect, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import Link from '@/components/common/Link';
import { useApi, useUserWebsitesQuery } from '@/components/hooks';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import {
  parseStudioLayoutJson,
  reorderWidgets,
  serializeStudioLayoutJson,
} from '@/lib/studio/layout-schema';
import { DASHBOARD_TEMPLATES, getDashboardTemplate } from '@/lib/studio/templates';
import type {
  DashboardTemplate,
  StudioDashboardLayout,
  WidgetInstance,
  WidgetType,
} from '@/lib/studio/types';
import { clampWidgetColSpan, createWidgetInstance } from '@/lib/studio/widget-registry';
import { BentoGrid } from './BentoGrid';
import { TemplateGallery } from './TemplateGallery';
import { WidgetPicker } from './WidgetPicker';
import { WidgetRenderer } from './widgets/WidgetRenderer';

const STORAGE_TEMPLATE_KEY = 'flowlens_studio_template_id';
const STORAGE_WEBSITE_KEY = 'flowlens_studio_website_id';
const CURATED_TEMPLATES = DASHBOARD_TEMPLATES.filter(t => t.id !== 'blank-custom');

export function StudioDashboard({
  editing = false,
  fixedWebsiteId,
}: {
  editing?: boolean;
  fixedWebsiteId?: string;
}) {
  const { get, post, del } = useApi();
  const { data: websitesRes, isLoading: websitesLoading } = useUserWebsitesQuery(
    {},
    { pageSize: 50 },
  );
  const websites: Array<{ id: string; name: string; domain?: string }> = websitesRes?.data || [];

  const [templateId, setTemplateId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_TEMPLATE_KEY) || 'overview';
    }
    return 'overview';
  });

  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>(() => {
    if (fixedWebsiteId) return fixedWebsiteId;
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_WEBSITE_KEY) || '';
    }
    return '';
  });

  useEffect(() => {
    if (fixedWebsiteId) {
      setSelectedWebsiteId(fixedWebsiteId);
    }
  }, [fixedWebsiteId]);

  const [savedLayouts, setSavedLayouts] = useState<StudioDashboardLayout[]>([]);
  const [activeLayoutId, setActiveLayoutId] = useState<string>('');
  const [layoutName, setLayoutName] = useState<string>(
    () => getDashboardTemplate(templateId).title,
  );
  const [layoutDescription, setLayoutDescription] = useState<string>(
    () => getDashboardTemplate(templateId).description,
  );
  const [widgets, setWidgets] = useState<WidgetInstance[]>(
    () => getDashboardTemplate(templateId).widgets,
  );
  const [showWidgetPicker, setShowWidgetPicker] = useState(false);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

  // Load saved layouts for current user & website
  useEffect(() => {
    let active = true;
    const loadLayouts = async () => {
      try {
        const res: any = await get(
          '/studio/layouts',
          selectedWebsiteId ? { websiteId: selectedWebsiteId } : {},
        );
        if (!active) return;
        const list: StudioDashboardLayout[] = res?.layouts || [];
        setSavedLayouts(list);
        if (list.length > 0 && !activeLayoutId) {
          const first = list[0];
          setActiveLayoutId(first.id);
          setTemplateId(first.templateId);
          setLayoutName(first.name);
          setLayoutDescription(first.description || '');
          setWidgets(first.widgets);
        }
      } catch {
        // Ignore silent fetch errors during initial render
      }
    };
    loadLayouts();
    return () => {
      active = false;
    };
  }, [get, selectedWebsiteId]);

  const handleSelectTemplate = (tpl: DashboardTemplate) => {
    setTemplateId(tpl.id);
    setLayoutName(tpl.title);
    setLayoutDescription(tpl.description);
    setWidgets(tpl.widgets.map(w => ({ ...w })));
    setStatusMessage(`Loaded "${tpl.title}" template.`);
    setErrorMessage(null);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_TEMPLATE_KEY, tpl.id);
    }
  };

  const handleSelectSavedLayout = (id: string) => {
    const found = savedLayouts.find(l => l.id === id);
    if (!found) return;
    setActiveLayoutId(found.id);
    setTemplateId(found.templateId);
    setLayoutName(found.name);
    setLayoutDescription(found.description || '');
    setWidgets(found.widgets);
    setStatusMessage(`Loaded saved dashboard "${found.name}".`);
    setErrorMessage(null);
  };

  const handleWebsiteChange = (id: string) => {
    setSelectedWebsiteId(id);
    setActiveLayoutId('');
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_WEBSITE_KEY, id);
    }
  };

  const handleAddWidget = (type: WidgetType) => {
    const created = createWidgetInstance(type);
    setWidgets(prev => [...prev, created]);
    setStatusMessage(`Added "${created.title}" widget.`);
    setErrorMessage(null);
  };

  const handleRemoveWidget = (id: string) => {
    setWidgets(prev => prev.filter(w => w.id !== id));
  };

  const handleResizeWidget = (id: string, nextColSpan: number) => {
    setWidgets(prev =>
      prev.map(w => (w.id === id ? { ...w, colSpan: clampWidgetColSpan(w.type, nextColSpan) } : w)),
    );
  };

  const handleReorderWidgets = (sourceId: string, targetId: string) => {
    setWidgets(prev => reorderWidgets(prev, sourceId, targetId));
  };

  const handleResetLayout = () => {
    const tpl = getDashboardTemplate(templateId);
    setWidgets(tpl.widgets.map(w => ({ ...w })));
    setStatusMessage(`Reset layout to "${tpl.title}" defaults.`);
    setErrorMessage(null);
  };

  const handleDuplicateDashboard = () => {
    setActiveLayoutId('');
    setLayoutName(prev => `${prev} (Copy)`);
    setStatusMessage('Duplicated dashboard in editor. Click Save Dashboard to persist.');
    setErrorMessage(null);
  };

  const handleSaveDashboard = async () => {
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res: any = await post('/studio/layouts', {
        id: activeLayoutId || undefined,
        name: layoutName.trim() || 'Untitled Studio',
        description: layoutDescription.trim(),
        templateId,
        websiteId: selectedWebsiteId || undefined,
        widgets,
      });
      const saved: StudioDashboardLayout | undefined = res?.layout;
      if (saved) {
        setActiveLayoutId(saved.id);
        setSavedLayouts(prev => [saved, ...prev.filter(x => x.id !== saved.id)]);
        setStatusMessage(`Saved dashboard "${saved.name}".`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save dashboard.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async () => {
    if (!activeLayoutId) return;
    try {
      await del(`/studio/layouts?id=${encodeURIComponent(activeLayoutId)}`);
      setSavedLayouts(prev => prev.filter(x => x.id !== activeLayoutId));
      setActiveLayoutId('');
      setStatusMessage('Deleted saved dashboard.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete dashboard.');
    }
  };

  const handleExportJson = () => {
    const json = serializeStudioLayoutJson({
      id: activeLayoutId || 'unsaved',
      name: layoutName,
      description: layoutDescription,
      templateId,
      websiteId: selectedWebsiteId || undefined,
      updatedAt: new Date().toISOString(),
      widgets,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(layoutName || 'flowlens-studio').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported dashboard layout JSON.');
  };

  const handleImportJson = () => {
    try {
      const parsed = parseStudioLayoutJson(importJsonText);
      setLayoutName(parsed.name);
      setLayoutDescription(parsed.description);
      setTemplateId(parsed.templateId);
      setWidgets(parsed.widgets);
      setActiveLayoutId('');
      setShowImportBox(false);
      setImportJsonText('');
      setErrorMessage(null);
      setStatusMessage(`Imported layout "${parsed.name}" (${parsed.widgets.length} widgets).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid JSON layout.');
    }
  };

  return (
    <div
      data-test="flowlens-studio-dashboard"
      style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}
    >
      {/* Studio Toolbar */}
      <div
        className="fl-card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ flex: '1 1 240px' }}>
            {editing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  type="text"
                  aria-label="Dashboard name"
                  data-test="studio-name-input"
                  value={layoutName}
                  onChange={e => setLayoutName(e.target.value)}
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--fl-border-subtle)',
                    background: 'var(--zen-surface)',
                    color: 'var(--zen-fg)',
                    maxWidth: 340,
                  }}
                />
                <input
                  type="text"
                  aria-label="Dashboard description"
                  data-test="studio-desc-input"
                  value={layoutDescription}
                  onChange={e => setLayoutDescription(e.target.value)}
                  placeholder="Dashboard description..."
                  style={{
                    fontSize: 12,
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--fl-border-subtle)',
                    background: 'var(--zen-surface)',
                    color: 'var(--zen-fg-muted)',
                    maxWidth: 460,
                  }}
                />
              </div>
            ) : (
              <>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--zen-fg)' }}>
                  {layoutName}
                </div>
                <div style={{ fontSize: 12, color: 'var(--zen-fg-muted)' }}>
                  {layoutDescription}
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {savedLayouts.length > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span style={{ color: 'var(--zen-fg-muted)' }}>Saved:</span>
                <select
                  aria-label="Select saved dashboard"
                  data-test="studio-saved-select"
                  value={activeLayoutId}
                  onChange={e => handleSelectSavedLayout(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--fl-border-subtle)',
                    background: 'var(--zen-surface)',
                    color: 'var(--zen-fg)',
                    fontSize: 12,
                  }}
                >
                  <option value="">-- Unsaved / Template --</option>
                  {savedLayouts.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {!fixedWebsiteId && websites.length > 0 && (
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

            {!editing && (
              <Link
                href="/dashboard/edit"
                data-test="studio-customize-link"
                style={{
                  ...actionBtnStyle(false),
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                Customize
              </Link>
            )}
          </div>
        </div>

        {/* Floating Pill Template Switcher (Clean View Mode) */}
        {!editing && (
          <nav
            aria-label="Dashboard templates"
            data-test="studio-template-pills"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              paddingTop: 8,
              borderTop: '1px solid var(--fl-border-subtle)',
            }}
          >
            {CURATED_TEMPLATES.map(tpl => {
              const active = tpl.id === templateId && !activeLayoutId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  data-test={`template-pill-${tpl.id}`}
                  onClick={() => {
                    setActiveLayoutId('');
                    handleSelectTemplate(tpl);
                  }}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    border: '1px solid var(--fl-border-subtle)',
                    background: active ? 'var(--fl-nav-active-bg)' : 'var(--zen-surface-sunken)',
                    color: active ? 'var(--fl-nav-active-fg)' : 'var(--zen-fg-muted)',
                    fontSize: 12,
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  {tpl.title}
                </button>
              );
            })}
            {selectedWebsiteId && (
              <div
                data-test="studio-quick-explorers"
                style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  alignItems: 'center',
                }}
              >
                <Link
                  href={`/websites/${selectedWebsiteId}/sessions`}
                  style={quickExplorerLinkStyle()}
                >
                  Sessions
                </Link>
                <Link
                  href={`/websites/${selectedWebsiteId}/user-journey`}
                  style={quickExplorerLinkStyle()}
                >
                  User Journey
                </Link>
                <Link
                  href={`/websites/${selectedWebsiteId}/master-graph`}
                  style={quickExplorerLinkStyle()}
                >
                  Master Graph
                </Link>
                <Link
                  href={`/websites/${selectedWebsiteId}/anomalies`}
                  style={quickExplorerLinkStyle()}
                >
                  Anomaly Detection
                </Link>
                <a
                  href={`/demo-store/index.html?websiteId=${selectedWebsiteId}`}
                  target="_blank"
                  rel="noreferrer"
                  style={quickExplorerLinkStyle()}
                >
                  {'Demo Store \u2197'}
                </a>
              </div>
            )}
          </nav>
        )}

        {/* Customization Action Bar (Edit Mode Only) */}
        {editing && (
          <div
            data-test="studio-edit-actions"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              paddingTop: 10,
              borderTop: '1px solid var(--fl-border-subtle)',
            }}
          >
            <button
              type="button"
              data-test="studio-add-widget-toggle"
              onClick={() => setShowWidgetPicker(v => !v)}
              style={actionBtnStyle(showWidgetPicker)}
            >
              {showWidgetPicker ? 'Hide Widget Picker' : '+ Add Widget'}
            </button>
            <button
              type="button"
              data-test="studio-save-btn"
              disabled={saving}
              onClick={handleSaveDashboard}
              style={{
                ...actionBtnStyle(true),
                opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? 'Saving...' : 'Save Dashboard'}
            </button>
            <button
              type="button"
              data-test="studio-duplicate-btn"
              onClick={handleDuplicateDashboard}
              style={actionBtnStyle(false)}
            >
              Duplicate
            </button>
            <button
              type="button"
              data-test="studio-reset-btn"
              onClick={handleResetLayout}
              style={actionBtnStyle(false)}
            >
              Reset to Template
            </button>
            <button
              type="button"
              data-test="studio-export-btn"
              onClick={handleExportJson}
              style={actionBtnStyle(false)}
            >
              Export JSON
            </button>
            <button
              type="button"
              data-test="studio-import-toggle"
              onClick={() => setShowImportBox(v => !v)}
              style={actionBtnStyle(showImportBox)}
            >
              Import JSON
            </button>
            {activeLayoutId && (
              <button
                type="button"
                data-test="studio-delete-btn"
                onClick={handleDeleteSaved}
                style={actionBtnStyle(false)}
              >
                Delete Saved
              </button>
            )}
          </div>
        )}

        {statusMessage && (
          <div style={{ fontSize: 12, color: '#16a34a' }} role="status">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div style={{ fontSize: 12, color: '#ef4444' }} role="alert">
            {errorMessage}
          </div>
        )}
      </div>

      {/* JSON Import Panel */}
      {editing && showImportBox && (
        <div
          className="fl-card"
          data-test="studio-import-panel"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <strong style={{ fontSize: 13 }}>Import FlowLens Studio Layout JSON</strong>
          <textarea
            aria-label="Paste layout JSON"
            data-test="studio-import-textarea"
            rows={5}
            value={importJsonText}
            onChange={e => setImportJsonText(e.target.value)}
            placeholder='{"name":"My Layout","templateId":"executive-overview","widgets":[...]}'
            style={{
              width: '100%',
              padding: 10,
              borderRadius: 8,
              border: '1px solid var(--fl-border-subtle)',
              background: 'var(--zen-surface)',
              color: 'var(--zen-fg)',
              fontFamily: 'monospace',
              fontSize: 12,
            }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              data-test="studio-import-apply-btn"
              onClick={handleImportJson}
              style={actionBtnStyle(true)}
            >
              Apply Imported Layout
            </button>
            <button
              type="button"
              onClick={() => setShowImportBox(false)}
              style={actionBtnStyle(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Widget Picker */}
      {editing && showWidgetPicker && <WidgetPicker onAddWidget={handleAddWidget} />}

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
        <Empty
          message={
            editing
              ? 'Blank canvas. Click "+ Add Widget" above to add widgets or choose a template.'
              : 'No widgets configured. Click Design to add widgets or choose a template.'
          }
        />
      ) : (
        <BentoGrid
          widgets={widgets}
          editing={editing}
          onReorder={handleReorderWidgets}
          renderWidget={(widget, dragHandlers) => (
            <WidgetRenderer
              key={widget.id}
              websiteId={selectedWebsiteId}
              widget={widget}
              cardProps={{
                editing,
                draggable: editing,
                onRemove: handleRemoveWidget,
                onResize: handleResizeWidget,
                ...dragHandlers,
              }}
            />
          )}
        />
      )}
    </div>
  );
}

function actionBtnStyle(primary: boolean) {
  return {
    padding: '6px 12px',
    borderRadius: 8,
    border: '1px solid var(--fl-border-subtle)',
    background: primary ? 'var(--zen-primary)' : 'var(--zen-surface-sunken)',
    color: primary ? 'var(--zen-primary-fg)' : 'var(--zen-fg)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  };
}

function quickExplorerLinkStyle() {
  return {
    padding: '4px 10px',
    borderRadius: 999,
    border: '1px solid var(--fl-border-subtle)',
    background: 'var(--zen-surface)',
    color: 'var(--zen-fg)',
    fontSize: 11.5,
    fontWeight: 500,
    textDecoration: 'none',
  };
}
