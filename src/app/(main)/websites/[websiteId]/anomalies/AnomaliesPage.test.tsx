import { fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { AnomaliesPage } from './AnomaliesPage';

const mockUseAnomaliesQuery = vi.fn();
const mockPost = vi.fn();
const mockRefetch = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useAnomaliesQuery: (...args: unknown[]) => mockUseAnomaliesQuery(...args),
    useApi: () => ({
      post: (...args: unknown[]) => mockPost(...args),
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
  WebsiteControls: () => <div data-test="website-controls">WebsiteControls</div>,
}));

vi.mock('@/components/common/Link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('AnomaliesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders insufficient-data notice and empty table when model is untrained', () => {
    mockUseAnomaliesQuery.mockReturnValue({
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      data: {
        records: [],
        summary: {
          totalAnalyzed: 0,
          unusualCount: 0,
          normalCount: 0,
          anomalyPercentage: 0,
          lastAnalyzedAt: null,
          scoreDistribution: [
            { bucket: '0.0–0.2', count: 0 },
            { bucket: '0.2–0.4', count: 0 },
            { bucket: '0.4–0.6', count: 0 },
            { bucket: '0.6–0.8', count: 0 },
            { bucket: '0.8–1.0', count: 0 },
          ],
        },
        modelStatus: {
          status: 'untrained',
          website_id: 'site-1',
          min_required_samples: 15,
        },
      },
    });

    render(<AnomaliesPage websiteId="site-1" />);

    expect(screen.getByTestId('anomalies-summary-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('anomalies-insufficient-notice')).toBeInTheDocument();
    expect(screen.getByTestId('anomalies-empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('anomalies-analyze-btn')).toBeDisabled();
  });

  it('renders analyzed flagged sessions, distribution, and triggers evaluation', async () => {
    mockUseAnomaliesQuery.mockReturnValue({
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      data: {
        records: [
          {
            id: 'anom-1',
            websiteId: 'site-1',
            sessionId: 'sess-unusual-1234',
            modelVersion: 'iforest-v1',
            anomalyScore: 0.842,
            classification: 'unusual',
            observations: ['Navigation frequency (24.0 events/min) exceeds baseline.'],
            features: { events_per_minute: 24.0 },
            analyzedAt: '2026-10-02T12:00:00Z',
            browser: 'chrome',
            device: 'desktop',
          },
        ],
        summary: {
          totalAnalyzed: 1,
          unusualCount: 1,
          normalCount: 0,
          anomalyPercentage: 100,
          lastAnalyzedAt: '2026-10-02T12:00:00Z',
          scoreDistribution: [
            { bucket: '0.0–0.2', count: 0 },
            { bucket: '0.2–0.4', count: 0 },
            { bucket: '0.4–0.6', count: 0 },
            { bucket: '0.6–0.8', count: 0 },
            { bucket: '0.8–1.0', count: 1 },
          ],
        },
        modelStatus: {
          status: 'trained',
          website_id: 'site-1',
          model_version: 'iforest-v1',
          sample_count: 45,
          contamination: 0.08,
          random_state: 42,
          training_duration_ms: 120,
          artifact_size_bytes: 18432,
          feature_names: ['total_page_visits', 'unique_pages_visited'],
        },
      },
    });

    mockPost.mockResolvedValue({
      evaluation: {
        benchmark_type: 'synthetic_held_out',
        is_synthetic: true,
        seed: 42,
        train_samples: 110,
        test_samples: 80,
        test_normal_count: 60,
        test_unusual_count: 20,
        isolation_forest: {
          precision: 0.9,
          recall: 0.95,
          f1_score: 0.92,
          roc_auc: 0.98,
          false_positive_rate: 0.03,
          confusion_matrix: { tn: 58, fp: 2, fn: 1, tp: 19 },
          inference_latency_ms: 8.5,
        },
        statistical_baseline: {
          precision: 0.75,
          recall: 0.7,
          f1_score: 0.72,
          roc_auc: 0.81,
          false_positive_rate: 0.08,
          confusion_matrix: { tn: 55, fp: 5, fn: 6, tp: 14 },
          inference_latency_ms: 3.1,
        },
      },
    });

    render(<AnomaliesPage websiteId="site-1" />);

    expect(screen.getByTestId('anomaly-row-sess-unusual-1234')).toBeInTheDocument();
    expect(screen.getByText('0.842')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /inspect/i })).toHaveAttribute(
      'href',
      '/websites/site-1/user-journey?session=sess-unusual-1234',
    );

    fireEvent.click(screen.getByTestId('anomalies-eval-btn'));
    expect(await screen.findByTestId('anomalies-eval-results')).toBeInTheDocument();
  });
});
