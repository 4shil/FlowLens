import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { IntelligenceOverviewPage } from './IntelligenceOverviewPage';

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
          health: {
            score: 84.5,
            status: 'healthy',
            formula: 'Weighted average of available normalized components.',
            components: [
              { key: 'normality', label: 'Session Normality', value: 88, weight: 0.35, detail: '4.8% anomaly rate' },
            ],
          },
          findings: [
            {
              id: 'f-1',
              title: '5 Unusual Sessions Flagged',
              priority: 'high',
              category: 'anomaly',
              description: 'Isolation Forest flagged 5 sessions.',
              supportingEvidence: 'Events/min above p95.',
              relatedSessions: ['sess-1'],
              relatedPages: [],
              modelOrMethod: 'Isolation Forest (iforest-v1)',
              scoreOrProbability: 'Top score 0.89',
              limitations: 'Statistical outlier indicator only.',
              suggestions: ['Inspect in User Journey.'],
            },
          ],
          models: [
            {
              model_type: 'anomaly_detection',
              display_name: 'Session Anomaly Detection',
              algorithm: 'Isolation Forest',
              status: 'trained',
              model_version: 'iforest-v1',
              sample_count: 100,
            },
          ],
          anomalies: {
            summary: {
              totalAnalyzed: 100,
              unusualCount: 5,
              anomalyPercentage: 5,
              timeline: [{ date: '2026-10-01', total: 50, unusual: 3, rate: 6 }],
            },
          },
          clustering: { profiles: [{ cluster_id: 0, label: 'Explorers', share_pct: 60 }], points: [] },
          friction: { pages: [{ page: '/checkout', friction_score: 42 }], metrics: { mean_friction_score: 21, high_friction_sessions: 1 } },
          conversion: { metrics: { roc_auc: 0.88, conversion_rate: 0.2 } },
          forecasting: { historical: [], forecast: [{ predicted: 140 }], deviations: [], method: 'holt_winters_seasonal' },
          navigation: { topNodes: [], transitionProbs: {} },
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

describe('IntelligenceOverviewPage', () => {
  it('renders health breakdown, model strip, findings, and timelines', () => {
    render(<IntelligenceOverviewPage websiteId="site-1" />);

    expect(screen.getByTestId('intelligence-overview-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('intelligence-health-breakdown')).toBeInTheDocument();
    expect(screen.getByTestId('intelligence-model-health-strip')).toBeInTheDocument();
    expect(screen.getByTestId('intelligence-findings-card')).toBeInTheDocument();
    expect(screen.getByTestId('intelligence-unusual-timeline')).toBeInTheDocument();
    expect(screen.getByText('84.5/100')).toBeInTheDocument();
  });
});
