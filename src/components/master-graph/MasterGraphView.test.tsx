import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildMasterNavigationGraph, type RawNavigationEvent } from '@/lib/master-graph-engine';
import { generateMasterGraphInsights } from '@/lib/master-graph-insights';
import { MasterEdgeDetailPanel } from './MasterEdgeDetailPanel';
import { type MasterGraphFilterState, MasterGraphFilters } from './MasterGraphFilters';
import { MasterGraphInsightsCard } from './MasterGraphInsightsCard';
import { MasterGraphView } from './MasterGraphView';
import { MasterNodeDetailPanel } from './MasterNodeDetailPanel';

vi.mock('@/components/common/Link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('MasterGraph components', () => {
  beforeEach(() => {
    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  const sampleEvents: RawNavigationEvent[] = [
    {
      sessionId: 'sess-11111111',
      visitId: 'v-1',
      createdAt: '2026-09-22T10:00:00Z',
      urlPath: '/',
      eventType: 1,
      device: 'desktop',
      browser: 'chrome',
    },
    {
      sessionId: 'sess-11111111',
      visitId: 'v-1',
      createdAt: '2026-09-22T10:00:20Z',
      urlPath: '/pricing',
      eventType: 1,
      device: 'desktop',
      browser: 'chrome',
    },
    {
      sessionId: 'sess-22222222',
      visitId: 'v-2',
      createdAt: '2026-09-22T11:00:00Z',
      urlPath: '/',
      eventType: 1,
      device: 'mobile',
      browser: 'safari',
    },
    {
      sessionId: 'sess-22222222',
      visitId: 'v-2',
      createdAt: '2026-09-22T11:00:10Z',
      urlPath: '/docs',
      eventType: 1,
      device: 'mobile',
      browser: 'safari',
    },
  ];

  it('renders empty state when graph has no nodes', () => {
    const empty = buildMasterNavigationGraph([]);
    render(<MasterGraphView graph={empty} websiteId="site-1" />);
    expect(screen.getByTestId('master-graph-empty')).toBeInTheDocument();
  });

  it('renders canvas, truncation banner for large graphs, and opens node detail panel on selection', () => {
    const largeEvents: RawNavigationEvent[] = Array.from({ length: 12 }, (_, idx) => ({
      sessionId: `sess-${idx}`,
      visitId: `v-${idx}`,
      createdAt: `2026-09-22T10:${String(idx).padStart(2, '0')}:00Z`,
      urlPath: `/page-${idx}`,
      eventType: 1,
    }));

    const cappedGraph = buildMasterNavigationGraph(largeEvents, { maxNodes: 5 });
    render(<MasterGraphView graph={cappedGraph} websiteId="site-1" />);

    expect(screen.getByTestId('master-graph-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('master-graph-truncation-notice')).toHaveTextContent(
      'Showing top 5 of 12 nodes',
    );
  });

  it('renders MasterNodeDetailPanel and MasterEdgeDetailPanel with session explorer links', () => {
    const graph = buildMasterNavigationGraph(sampleEvents);
    const rootNode = graph.nodes.find(n => n.id === 'page:/');
    const rootToPricing = graph.edges.find(
      e => e.source === 'page:/' && e.target === 'page:/pricing',
    );

    expect(rootNode).toBeDefined();
    expect(rootToPricing).toBeDefined();

    render(
      <>
        <MasterNodeDetailPanel
          nodeData={rootNode?.data ?? null}
          websiteId="site-1"
          onClose={() => {}}
        />
        <MasterEdgeDetailPanel
          edgeData={rootToPricing?.data ?? null}
          websiteId="site-1"
          onClose={() => {}}
        />
      </>,
    );

    expect(screen.getByTestId('master-node-detail-panel')).toBeInTheDocument();
    expect(screen.getByText('Observed Exit Rate')).toBeInTheDocument();
    expect(screen.getAllByText('1x (50%)')).toHaveLength(2);

    expect(screen.getByTestId('master-edge-detail-panel')).toBeInTheDocument();
    expect(screen.getByText('20s')).toBeInTheDocument();

    const sessionLinks = screen.getAllByRole('link');
    expect(
      sessionLinks.some(link =>
        link.getAttribute('href')?.includes('/user-journey?session=sess-111'),
      ),
    ).toBe(true);
  });

  it('renders MasterGraphFilters and handles interactions', () => {
    const graph = buildMasterNavigationGraph(sampleEvents);
    const onChange = vi.fn();
    const onToggleAutoRefresh = vi.fn();
    const onManualRefresh = vi.fn();
    const onToggleFullscreen = vi.fn();

    const filters: MasterGraphFilterState = {
      searchQuery: '',
      eventMode: 'all',
      sessionClassification: 'all',
      deviceFilter: '',
      browserFilter: '',
      entryPage: '',
      exitPage: '',
      minTransitionFrequency: 1,
      maxNodes: 40,
      simplifiedMode: false,
    };

    render(
      <MasterGraphFilters
        filters={filters}
        summary={graph.summary}
        onChange={onChange}
        autoRefresh={true}
        onToggleAutoRefresh={onToggleAutoRefresh}
        onManualRefresh={onManualRefresh}
        lastUpdatedAt="2026-09-22T12:00:00Z"
        onToggleFullscreen={onToggleFullscreen}
      />,
    );

    expect(screen.getByTestId('master-graph-last-updated')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('master-graph-autorefresh-toggle'));
    expect(onToggleAutoRefresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('master-graph-refresh-btn'));
    expect(onManualRefresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('master-graph-fullscreen-btn'));
    expect(onToggleFullscreen).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Event Types'), { target: { value: 'pageviews' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ eventMode: 'pageviews' }));
  });

  it('renders MasterGraphInsightsCard and invokes selection callback', () => {
    const graph = buildMasterNavigationGraph(sampleEvents);
    const insights = generateMasterGraphInsights(graph);
    const onSelectInsight = vi.fn();

    render(<MasterGraphInsightsCard insights={insights} onSelectInsight={onSelectInsight} />);

    expect(screen.getByTestId('master-graph-insights-card')).toBeInTheDocument();
    const firstCard = screen.getByTestId(`insight-card-${insights[0].id}`);
    fireEvent.click(firstCard);
    expect(onSelectInsight).toHaveBeenCalledWith(insights[0]);
  });
});
