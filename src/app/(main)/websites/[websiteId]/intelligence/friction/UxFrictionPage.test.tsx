import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { UxFrictionPage } from './UxFrictionPage';

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useApi: () => ({
      get: vi.fn(),
      post: vi.fn(),
      useQuery: () => ({
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        data: {
          modelStatus: {
            status: 'trained',
            model_version: 'friction-v1',
            sample_count: 50,
          },
          methodologyNote:
            'Scores measure observed behavioral friction indicators rather than confirmed user frustration.',
          metrics: {
            mean_friction_score: 28.4,
            p90_friction_score: 64.2,
            high_friction_sessions: 4,
            moderate_friction_sessions: 10,
            pages_analyzed: 5,
          },
          pages: [
            {
              page: '/checkout',
              friction_score: 72.5,
              severity: 'high',
              visits: 30,
              unique_sessions: 22,
              loop_hits: 5,
              repeat_hits: 4,
              error_hits: 3,
              rapid_hits: 2,
              avg_dwell_sec: 14.2,
              observations: ['30 visits across 22 sessions'],
              suggestions: ['Investigate 3 recorded error(s) linked to /checkout.'],
            },
          ],
          problematicPaths: [
            {
              from_page: '/cart',
              to_page: '/checkout',
              transitions: 18,
              repeat_count: 3,
              rapid_count: 1,
              avg_duration_sec: 9.5,
              mean_session_friction: 58.2,
            },
          ],
          sessionScores: [
            {
              session_id: 'sess-fric-1',
              friction_score: 74.0,
              severity: 'high',
              indicators: [{ label: '3 recorded error(s)', detail: 'Errors on /checkout' }],
            },
          ],
        },
      }),
    }),
    useDateRange: () => ({
      dateRange: {
        startDate: new Date('2026-10-01T00:00:00Z'),
        endDate: new Date('2026-10-07T23:59:59Z'),
      },
    }),
  };
});

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="website-controls" />,
}));

vi.mock('@/components/common/Link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('UxFrictionPage', () => {
  it('renders disclaimer, heatmap, problematic paths, and session friction table', () => {
    render(<UxFrictionPage websiteId="site-1" />);

    expect(screen.getByTestId('friction-methodology-note')).toBeInTheDocument();
    expect(screen.getByTestId('friction-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('ux-friction-heatmap')).toBeInTheDocument();
    expect(screen.getByTestId('ux-friction-page-inspector')).toBeInTheDocument();
    expect(screen.getByTestId('friction-paths-table')).toBeInTheDocument();
    expect(screen.getByTestId('friction-sessions-table')).toBeInTheDocument();
  });
});
