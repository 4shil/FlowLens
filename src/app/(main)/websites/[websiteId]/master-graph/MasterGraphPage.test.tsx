import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildMasterNavigationGraph, type RawNavigationEvent } from '@/lib/master-graph-engine';
import { generateMasterGraphInsights } from '@/lib/master-graph-insights';
import { render, screen } from '@/test/render';
import { MasterGraphPage } from './MasterGraphPage';

const mockUseMasterGraphQuery = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useMasterGraphQuery: (...args: unknown[]) => mockUseMasterGraphQuery(...args),
  };
});

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="website-controls">WebsiteControls</div>,
}));

vi.mock('@/components/master-graph/MasterGraphView', () => ({
  MasterGraphView: ({ graph, searchQuery }: any) => (
    <div data-test="mock-master-graph-view">
      Nodes:{graph.nodes.length}|Edges:{graph.edges.length}|Search:{searchQuery}
    </div>
  ),
}));

describe('MasterGraphPage', () => {
  const events: RawNavigationEvent[] = [
    {
      sessionId: 'sess-1',
      visitId: 'v-1',
      createdAt: '2026-09-22T10:00:00Z',
      urlPath: '/',
      eventType: 1,
      device: 'desktop',
      browser: 'chrome',
    },
    {
      sessionId: 'sess-1',
      visitId: 'v-1',
      createdAt: '2026-09-22T10:00:15Z',
      urlPath: '/pricing',
      eventType: 1,
      device: 'desktop',
      browser: 'chrome',
    },
  ];

  it('renders loading and error states properly', () => {
    mockUseMasterGraphQuery.mockReturnValue({
      isLoading: true,
      isFetching: true,
      data: undefined,
      error: null,
      refetch: vi.fn(),
    });

    const { rerender } = render(<MasterGraphPage websiteId="site-1" />);
    expect(screen.getByTestId('master-graph-loading')).toBeInTheDocument();

    mockUseMasterGraphQuery.mockReturnValue({
      isLoading: false,
      isFetching: false,
      data: undefined,
      error: new Error('Database error'),
      refetch: vi.fn(),
    });

    rerender(<MasterGraphPage websiteId="site-1" />);
    expect(screen.getByTestId('master-graph-error')).toBeInTheDocument();
    expect(screen.getByText('Database error')).toBeInTheDocument();
  });

  it('renders KPIs, filters, graph, insights, and supports auto-refresh toggle + manual refresh', () => {
    const graph = buildMasterNavigationGraph(events);
    const insights = generateMasterGraphInsights(graph);
    const mockRefetch = vi.fn();

    mockUseMasterGraphQuery.mockReturnValue({
      isLoading: false,
      isFetching: false,
      data: {
        graph,
        insights,
        generatedAt: '2026-09-22T12:00:00Z',
      },
      error: null,
      refetch: mockRefetch,
    });

    render(<MasterGraphPage websiteId="site-1" />);

    expect(screen.getByTestId('website-controls')).toBeInTheDocument();
    expect(screen.getByTestId('master-graph-filters')).toBeInTheDocument();
    expect(screen.getByTestId('master-graph-summary-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('mock-master-graph-view')).toHaveTextContent('Nodes:2|Edges:1');
    expect(screen.getByTestId('master-graph-insights-card')).toBeInTheDocument();

    // Auto-refresh toggle passes refetchInterval=false when turned off
    const autoBtn = screen.getByTestId('master-graph-autorefresh-toggle');
    expect(autoBtn).toHaveTextContent('Auto-refresh: On');
    fireEvent.click(autoBtn);
    expect(autoBtn).toHaveTextContent('Auto-refresh: Off');
    expect(mockUseMasterGraphQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ websiteId: 'site-1' }),
      expect.objectContaining({ refetchInterval: false }),
    );

    // Manual refresh button calls refetch
    fireEvent.click(screen.getByTestId('master-graph-refresh-btn'));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });
});
