import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudioDashboard } from './StudioDashboard';

vi.mock('@/components/hooks', () => ({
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
      graph: { summary: { totalSessions: 50 }, nodes: [{ id: 'n1' }], edges: [] },
      insights: [],
    },
    isLoading: false,
  }),
  useRealtimeQuery: () => ({
    data: { totals: { visitors: 2 }, events: [] },
    isLoading: false,
  }),
  useMessages: () => ({
    t: (m: any) => (typeof m === 'string' ? m : m?.defaultMessage || 'Message'),
    messages: {
      noDataAvailable: { defaultMessage: 'No data' },
      error: { defaultMessage: 'Error' },
    },
  }),
}));

vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <div data-testid="date-filter" />,
}));

vi.mock('@/components/common/Link', () => ({
  default: ({ children, href }: any) => <a href={href}>{children}</a>,
}));

describe('StudioDashboard', () => {
  it('renders template gallery in edit mode and switches templates', () => {
    const { container } = render(<StudioDashboard editing />);

    expect(container.querySelector('[data-test="studio-template-gallery"]')).toBeTruthy();
    expect(container.querySelector('[data-test="template-card-executive-overview"]')).toBeTruthy();
    expect(container.querySelector('[data-test="template-card-ecommerce-funnel"]')).toBeTruthy();

    const anomBtn = container.querySelector('[data-test="use-template-anomaly-intelligence"]')!;
    fireEvent.click(anomBtn);
    expect(screen.getByText('Isolation Forest Summary')).toBeTruthy();

    const blankBtn = container.querySelector('[data-test="use-template-blank-custom"]')!;
    fireEvent.click(blankBtn);
    expect(screen.getByText(/Blank Custom Dashboard selected/i)).toBeTruthy();
  });
});
