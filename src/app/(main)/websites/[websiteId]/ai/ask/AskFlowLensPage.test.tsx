import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { AskFlowLensPage } from './AskFlowLensPage';

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useApi: () => ({
      get: vi.fn(),
      post: vi.fn(),
      del: vi.fn(),
      useQuery: () => ({
        data: {
          conversations: [{ id: 'conv-1', title: 'Friction audit', updatedAt: '2026-12-09T10:00:00Z' }],
          activeConversationId: 'conv-1',
          messages: [
            {
              id: 'm1',
              role: 'assistant',
              content: 'Checkout has elevated friction index 68/100.',
              toolCalls: [{ tool: 'get_ux_friction', ok: true }],
              citations: [{ label: 'UX Friction Analysis', href: '/websites/site-1/intelligence/friction', source: 'UX Friction' }],
              visualizations: [
                {
                  id: 'v1',
                  kind: 'bar_chart',
                  title: 'UX Friction Score by Page',
                  series: [{ name: 'Score', data: [{ x: '/checkout', y: 68 }] }],
                },
              ],
            },
          ],
        },
        refetch: vi.fn(),
      }),
    }),
    useDateRange: () => ({
      dateRange: {
        startDate: new Date('2026-10-01T00:00:00Z'),
        endDate: new Date('2026-10-07T23:59:59Z'),
      },
    }),
    useWebsiteSessionsQuery: () => ({ data: { data: [{ id: 'sess-1234', views: 5 }] } }),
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

describe('AskFlowLensPage', () => {
  it('renders conversation sidebar, session context, visualizations, and citations', () => {
    render(<AskFlowLensPage websiteId="site-1" />);
    expect(screen.getByTestId('ask-conversations-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('ask-session-context-select')).toBeInTheDocument();
    expect(screen.getByTestId('ask-messages-list')).toBeInTheDocument();
    expect(screen.getByTestId('ai-viz-bar_chart')).toBeInTheDocument();
    expect(screen.getByTestId('save-ai-viz-btn')).toBeInTheDocument();
  });
});
