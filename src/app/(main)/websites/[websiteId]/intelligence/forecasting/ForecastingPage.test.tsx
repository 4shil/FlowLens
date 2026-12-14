import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ForecastingPage } from './ForecastingPage';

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
            model_version: 'hw-forecast-v1',
            sample_count: 30,
          },
          granularity: 'day',
          method: 'holt_winters_seasonal(period=7)',
          isFallback: false,
          metrics: {
            mae: 6.4,
            rmse: 8.1,
            naive_mae: 19.2,
            naive_rmse: 23.0,
          },
          historical: [
            { timestamp: '2026-10-01T00:00:00Z', actual: 120, fitted: 118, is_deviation: false },
            { timestamp: '2026-10-02T00:00:00Z', actual: 260, fitted: 125, is_deviation: true, z_score: 3.1 },
          ],
          forecast: [
            {
              timestamp: '2026-10-03T00:00:00Z',
              predicted: 132,
              lower_80: 118,
              upper_80: 146,
              lower_95: 110,
              upper_95: 154,
            },
          ],
          deviations: [
            {
              timestamp: '2026-10-02T00:00:00Z',
              actual: 260,
              expected: 125,
              z_score: 3.1,
              direction: 'spike',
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

describe('ForecastingPage', () => {
  it('renders forecast chart, future buckets table, and deviations table', () => {
    render(<ForecastingPage websiteId="site-1" />);

    expect(screen.getByTestId('forecast-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('traffic-forecast-chart')).toBeInTheDocument();
    expect(screen.getByTestId('forecast-table-card')).toBeInTheDocument();
    expect(screen.getByTestId('forecast-deviations-card')).toBeInTheDocument();
  });
});
