import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { UserJourneyPage } from './UserJourneyPage';

const mockUseWebsiteSessionsQuery = vi.fn();
const mockUseSessionActivityQuery = vi.fn();
const mockRouterPush = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useNavigation: () => ({
      query: { session: 'session-abc-123' },
      router: { push: mockRouterPush },
      updateParams: (params: any) => `?session=${params.session}`,
      renderUrl: (path: string) => path,
    }),
    useDateRange: () => ({
      dateRange: {
        startDate: new Date('2026-09-01T00:00:00Z'),
        endDate: new Date('2026-09-30T23:59:59Z'),
      },
    }),
    useFormat: () => ({
      formatValue: (val: string) => val,
    }),
    useWebsiteSessionsQuery: () => mockUseWebsiteSessionsQuery(),
    useSessionActivityQuery: () => mockUseSessionActivityQuery(),
  };
});

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="website-controls">WebsiteControls</div>,
}));

vi.mock('@/components/common/Avatar', () => ({
  Avatar: ({ seed }: { seed: string }) => <div data-test="avatar">{seed?.slice(0, 4)}</div>,
}));

vi.mock('@/components/common/DateDistance', () => ({
  DateDistance: () => <span>2 hours ago</span>,
}));

vi.mock('@/components/common/TypeIcon', () => ({
  TypeIcon: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('@/components/journey/JourneyGraphView', () => ({
  JourneyGraphView: ({ sessionActivity }: { sessionActivity: any[] }) => (
    <div data-test="mock-journey-graph-view">
      JourneyGraphView with {sessionActivity.length} events
    </div>
  ),
}));

describe('UserJourneyPage', () => {
  it('renders sessions list and active journey graph', () => {
    mockUseWebsiteSessionsQuery.mockReturnValue({
      isLoading: false,
      data: {
        data: [
          {
            id: 'session-abc-123',
            createdAt: '2026-09-12T10:00:00Z',
            views: 5,
            events: 2,
            browser: 'Chrome',
            country: 'US',
            city: 'New York',
          },
          {
            id: 'session-xyz-789',
            createdAt: '2026-09-12T11:00:00Z',
            views: 3,
            events: 0,
            browser: 'Firefox',
            country: 'CA',
            city: 'Toronto',
          },
        ],
      },
    });

    mockUseSessionActivityQuery.mockReturnValue({
      isLoading: false,
      isFetching: false,
      data: [
        {
          eventId: 'evt-1',
          createdAt: '2026-09-12T10:00:00Z',
          urlPath: '/home',
          urlQuery: '',
          referrerDomain: '',
          eventType: 1,
          eventName: '',
          visitId: 'v1',
          hostname: 'example.com',
          hasData: false,
        },
      ],
      refetch: vi.fn(),
    });

    render(<UserJourneyPage websiteId="site-1" />);

    expect(screen.getByTestId('website-controls')).toBeInTheDocument();
    expect(screen.getByTestId('session-explorer')).toBeInTheDocument();
    expect(screen.getByText('Recorded Sessions (2)')).toBeInTheDocument();
    expect(screen.getAllByText('session-...').length).toBe(2);
    expect(screen.getByText('Session')).toBeInTheDocument();
    expect(screen.getByText('session-abc-123')).toBeInTheDocument();
    expect(screen.getByTestId('mock-journey-graph-view')).toBeInTheDocument();
    expect(screen.getByText('JourneyGraphView with 1 events')).toBeInTheDocument();
  });

  it('renders empty message when no sessions exist', () => {
    mockUseWebsiteSessionsQuery.mockReturnValue({
      isLoading: false,
      data: { data: [] },
    });

    mockUseSessionActivityQuery.mockReturnValue({
      isLoading: false,
      isFetching: false,
      data: [],
      refetch: vi.fn(),
    });

    render(<UserJourneyPage websiteId="site-1" />);

    expect(screen.getByText('No sessions found for selected date range.')).toBeInTheDocument();
  });
});
