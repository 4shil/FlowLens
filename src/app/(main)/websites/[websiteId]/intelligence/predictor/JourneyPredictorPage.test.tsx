import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { JourneyPredictorPage } from './JourneyPredictorPage';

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
            model_version: 'markov-v1',
            sample_count: 80,
          },
          metrics: {
            top_1_accuracy: 0.62,
            top_3_accuracy: 0.91,
            mrr: 0.74,
            vocab_size: 10,
            total_transitions: 240,
          },
          topNodes: [
            {
              node_id: 'page:/',
              label: '/',
              visits: 80,
              predictions: [
                {
                  target_node: 'page:/pricing',
                  target_label: '/pricing',
                  count: 42,
                  probability: 0.52,
                  empirical_share: 0.525,
                },
              ],
            },
          ],
          transitionProbs: {
            'page:/': [
              {
                target_node: 'page:/pricing',
                target_label: '/pricing',
                count: 42,
                probability: 0.52,
                empirical_share: 0.525,
              },
            ],
          },
          deviations: [
            {
              session_id: 'sess-dev-1',
              step: 2,
              from_label: '/',
              to_label: '/404',
              observed_share: 0.01,
              expected_top: '/pricing',
              expected_share: 0.525,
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

describe('JourneyPredictorPage', () => {
  it('renders predictive navigation tree, ranked table, and deviations table', () => {
    render(<JourneyPredictorPage websiteId="site-1" />);

    expect(screen.getByTestId('predictor-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('predictive-navigation-tree')).toBeInTheDocument();
    expect(screen.getByTestId('predictor-ranked-table')).toBeInTheDocument();
    expect(screen.getByTestId('predictor-deviations-table')).toBeInTheDocument();
    expect(screen.getByText('62.0%')).toBeInTheDocument();
    expect(screen.getByText('91.0%')).toBeInTheDocument();
  });
});
