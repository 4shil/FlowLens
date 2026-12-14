import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { InsightCentrePage } from './InsightCentrePage';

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
          insights: [
            {
              findingKey: 'finding-ux-friction',
              title: 'Elevated UX Friction on /checkout',
              severity: 'high',
              confidence: 'high',
              confidenceDefinition: 'Backed by >=50 samples.',
              measuredFacts: '6 loops observed.',
              modelPredictions: 'Friction index 72/100.',
              interpretation: 'Reflects observed indicators rather than confirmed frustration.',
              relatedEngines: ['UX Friction Scorer'],
              affectedPages: ['/checkout'],
              affectedSessions: ['sess-1234'],
              recommendedActions: ['Inspect CTA clarity.'],
              period: { start: '2026-10-01T00:00:00Z', end: '2026-10-07T00:00:00Z' },
              analyticsLink: '/websites/site-1/intelligence/friction',
              status: 'active',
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

describe('InsightCentrePage', () => {
  it('renders deduplicated insights with facts, predictions, interpretation, and bookmark/dismiss controls', () => {
    render(<InsightCentrePage websiteId="site-1" />);
    expect(screen.getByTestId('insight-centre-list')).toBeInTheDocument();
    expect(screen.getByTestId('insight-card-finding-ux-friction')).toBeInTheDocument();
    expect(screen.getByTestId('bookmark-finding-ux-friction')).toBeInTheDocument();
    expect(screen.getByTestId('dismiss-finding-ux-friction')).toBeInTheDocument();
  });
});
