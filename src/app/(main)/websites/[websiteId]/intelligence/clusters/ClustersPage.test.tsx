import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ClustersPage } from './ClustersPage';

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
            model_version: 'kmeans-v1',
            sample_count: 60,
          },
          metrics: {
            k: 2,
            silhouette_score: 0.46,
            stability_ari: 0.88,
            pca_explained_variance: [0.42, 0.21],
            silhouette_curve: [{ k: 2, silhouette_score: 0.46 }],
          },
          pcaExplainedVariance: [0.42, 0.21],
          clusterProfiles: [
            {
              cluster_id: 0,
              label: 'High-Engagement Explorers',
              description: 'Deep multi-page exploration',
              size: 40,
              share_pct: 66.7,
              pca_centroid: { x: 1.2, y: 0.3 },
              centroid_features: { total_page_visits: 6.2 },
              distinguishing_traits: [
                {
                  feature: 'unique_pages_visited',
                  cluster_mean: 5.5,
                  overall_mean: 3.1,
                  z_score: 1.1,
                  direction: 'higher',
                },
              ],
              representative_sessions: [{ session_id: 'sess-rep-1', distance: 0.2, pca_x: 1.1, pca_y: 0.2 }],
            },
          ],
          points: [
            {
              session_id: 'sess-rep-1',
              cluster_id: 0,
              cluster_label: 'High-Engagement Explorers',
              pca_x: 1.1,
              pca_y: 0.2,
              features: { total_page_visits: 6, navigation_loop_count: 0, events_per_minute: 4.5 },
            },
          ],
          behavioralTrends: [],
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

describe('ClustersPage', () => {
  it('renders PCA scatter, cluster profiles, and clustered sessions table', () => {
    render(<ClustersPage websiteId="site-1" />);

    expect(screen.getByTestId('clusters-kpis')).toBeInTheDocument();
    expect(screen.getByTestId('pca-cluster-scatter')).toBeInTheDocument();
    expect(screen.getByTestId('cluster-profiles-grid')).toBeInTheDocument();
    expect(screen.getByTestId('cluster-sessions-table')).toBeInTheDocument();
    expect(screen.getAllByText('High-Engagement Explorers').length).toBeGreaterThanOrEqual(1);
  });
});
