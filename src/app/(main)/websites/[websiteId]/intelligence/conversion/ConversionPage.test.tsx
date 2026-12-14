import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ConversionPage } from './ConversionPage';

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
            model_version: 'rf-conv-v1',
            sample_count: 100,
          },
          goals: [
            {
              id: 'g-1',
              name: 'Order Complete',
              goalType: 'event',
              targetValue: 'complete_order',
              isActive: true,
            },
          ],
          metrics: {
            roc_auc: 0.89,
            f1_score: 0.81,
            precision: 0.78,
            recall: 0.85,
            brier_score: 0.09,
            conversion_rate: 0.22,
          },
          featureImportances: [
            { feature: 'total_custom_events', label: 'total custom events', importance: 0.34 },
          ],
          funnelInsights: [
            {
              feature: 'total_custom_events',
              importance: 0.34,
              converter_pre_mean: 2.8,
              non_converter_pre_mean: 0.6,
              direction: 'higher before conversion',
            },
          ],
          sessionPredictions: [
            {
              session_id: 'sess-conv-1',
              conversion_probability: 0.86,
              actual_converted: 1,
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

describe('ConversionPage', () => {
  it('renders goal configuration, feature importances, funnel insights, and predictions', () => {
    render(<ConversionPage websiteId="site-1" />);

    expect(screen.getByTestId('conversion-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('conversion-goals-panel')).toBeInTheDocument();
    expect(screen.getByTestId('feature-importance-chart')).toBeInTheDocument();
    expect(screen.getByTestId('conversion-funnel-insights')).toBeInTheDocument();
    expect(screen.getByTestId('conversion-predictions-table')).toBeInTheDocument();
  });
});
