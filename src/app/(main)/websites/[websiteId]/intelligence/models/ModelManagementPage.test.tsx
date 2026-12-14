import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ModelManagementPage } from './ModelManagementPage';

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
          models: [
            {
              model_type: 'anomaly_detection',
              display_name: 'Session Anomaly Detection',
              algorithm: 'Isolation Forest (CPU-only)',
              description: 'Detects unusual session patterns.',
              limitations: 'Statistical outlier indicator.',
              status: 'trained',
              model_version: 'iforest-v1',
              sample_count: 100,
              min_required_samples: 15,
              recommended_min_samples: 50,
              training_duration_ms: 42.5,
              inference_latency_ms: 8.1,
              feature_names: ['total_page_visits', 'unique_pages_visited'],
              history: [{ model_version: 'iforest-v1', sample_count: 100, training_duration_ms: 42.5 }],
            },
          ],
          jobs: [
            {
              id: 'job-1',
              modelType: 'anomaly_detection',
              action: 'train',
              status: 'completed',
              createdAt: '2026-10-01T10:00:00Z',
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

describe('ModelManagementPage', () => {
  it('renders model cards, hyperparameter controls, feature schema, and job table', () => {
    render(<ModelManagementPage websiteId="site-1" />);

    expect(screen.getByTestId('model-config-controls')).toBeInTheDocument();
    expect(screen.getByTestId('model-management-grid')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-anomaly_detection')).toBeInTheDocument();
    expect(screen.getByTestId('model-feature-schema-card')).toBeInTheDocument();
    expect(screen.getByTestId('model-jobs-table')).toBeInTheDocument();
  });
});
