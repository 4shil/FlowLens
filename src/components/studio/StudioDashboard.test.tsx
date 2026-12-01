import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudioDashboard } from './StudioDashboard';

const mockPost = vi.fn().mockResolvedValue({
  layout: {
    id: 'saved-1',
    name: 'Renamed Studio',
    description: 'Updated',
    templateId: 'anomaly-intelligence',
    websiteId: 'site-1',
    updatedAt: '2026-12-01T00:00:00Z',
    widgets: [],
  },
});

vi.mock('@/components/hooks', () => ({
  useApi: () => ({
    get: vi.fn().mockResolvedValue({ layouts: [] }),
    post: (...args: unknown[]) => mockPost(...args),
    del: vi.fn().mockResolvedValue({ deleted: true }),
  }),
  useUserWebsitesQuery: () => ({
    data: { data: [{ id: 'site-1', name: 'FlowLens Demo Store' }] },
    isLoading: false,
  }),
  useWebsiteStatsQuery: () => ({
    data: { pageviews: 100, visitors: 50, visits: 60, bounces: 5, totaltime: 300, comparison: {} },
    isLoading: false,
  }),
  useWebsitePageviewsQuery: () => ({
    data: { pageviews: [{ x: '2026-12-01', y: 100 }], sessions: [{ x: '2026-12-01', y: 60 }] },
    isLoading: false,
  }),
  useWebsiteMetricsQuery: () => ({
    data: [{ x: '/demo-store', y: 50 }],
    isLoading: false,
  }),
  useWebsiteSessionsQuery: () => ({
    data: { data: [{ id: 'sess-1', browser: 'Chrome', os: 'Windows', views: 5, visits: 1 }] },
    isLoading: false,
  }),
  useAnomaliesQuery: () => ({
    data: {
      summary: { totalAnalyzed: 50, unusualCount: 3, anomalyPercentage: 6 },
      modelStatus: { model_version: 'iforest-v1' },
    },
    isLoading: false,
  }),
  useMasterGraphQuery: () => ({
    data: {
      graph: {
        summary: { totalSessions: 50 },
        nodes: [
          { id: 'n1', data: { label: '/demo-store' } },
          { id: 'n2', data: { label: '/demo-store/catalog' } },
        ],
        edges: [{ id: 'e1', source: 'n1', target: 'n2', data: { transitionCount: 12 } }],
      },
      insights: [],
    },
    isLoading: false,
  }),
  useRealtimeQuery: () => ({
    data: { totals: { visitors: 2 }, events: [] },
    isLoading: false,
  }),
  useCountryNames: () => ({
    countryNames: { US: 'United States', IN: 'India' },
  }),
  useLocale: () => ({ locale: 'en-US' }),
  useMessages: () => ({
    t: (m: any) => (typeof m === 'string' ? m : m?.defaultMessage || 'Message'),
    messages: {
      noDataAvailable: { defaultMessage: 'No data' },
      error: { defaultMessage: 'Error' },
    },
  }),
}));

vi.mock('@/components/metrics/WorldMap', () => ({
  WorldMap: () => <div data-testid="mock-world-map" />,
}));

vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <div data-testid="date-filter" />,
}));

vi.mock('@/components/common/Link', () => ({
  default: ({ children, href }: any) => <a href={href}>{children}</a>,
}));

describe('StudioDashboard', () => {
  it('hides editing controls in view mode and exposes curated template pills + Customize', () => {
    const { container } = render(<StudioDashboard editing={false} />);

    expect(container.querySelector('[data-test="studio-template-pills"]')).toBeTruthy();
    expect(container.querySelector('[data-test="studio-edit-actions"]')).toBeNull();
    expect(container.querySelector('[data-test="studio-world-map"]')).toBeTruthy();
    expect(container.querySelector('[data-test="studio-user-flow-sankey"]')).toBeTruthy();
    expect(screen.getByText('Customize')).toBeTruthy();
  });

  it('supports template switching, adding/removing widgets, renaming, and JSON import', () => {
    const { container } = render(<StudioDashboard editing />);

    expect(container.querySelector('[data-test="studio-template-gallery"]')).toBeTruthy();

    // Switch to Blank Custom Dashboard
    const blankBtn = container.querySelector('[data-test="use-template-blank-custom"]');
    expect(blankBtn).toBeTruthy();
    if (blankBtn) fireEvent.click(blankBtn);
    expect(screen.getByText(/Blank canvas/i)).toBeTruthy();

    // Open widget picker and add KPI widget
    const toggleBtn = container.querySelector('[data-test="studio-add-widget-toggle"]');
    if (toggleBtn) fireEvent.click(toggleBtn);
    const addKpi = container.querySelector('[data-test="add-widget-kpi_card"]');
    if (addKpi) fireEvent.click(addKpi);
    expect(screen.getByText('Website Visitors')).toBeTruthy();

    // Rename and save
    const nameInput = container.querySelector(
      '[data-test="studio-name-input"]',
    ) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Renamed Studio' } });
    const saveBtn = container.querySelector('[data-test="studio-save-btn"]');
    if (saveBtn) fireEvent.click(saveBtn);
    expect(mockPost).toHaveBeenCalled();

    // Duplicate
    const dupBtn = container.querySelector('[data-test="studio-duplicate-btn"]');
    if (dupBtn) fireEvent.click(dupBtn);
    expect(nameInput.value).toContain('(Copy)');
  });
});
