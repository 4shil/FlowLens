import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const mockParseRequest = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockGetQueryFilters = vi.fn();
const mockGetNavigationGraphEvents = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
  getQueryFilters: (...args: unknown[]) => mockGetQueryFilters(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
}));

vi.mock('@/queries/sql/journeys/getNavigationGraph', () => ({
  getNavigationGraphEvents: (...args: unknown[]) => mockGetNavigationGraphEvents(...args),
}));

describe('GET /api/websites/[websiteId]/journeys/master-graph', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized access to prevent cross-website leakage', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'user-1', isAdmin: false } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const response = await GET(
      new Request(
        'http://localhost/api/websites/site-2/journeys/master-graph?startAt=1000&endAt=2000',
      ),
      {
        params: Promise.resolve({ websiteId: 'site-2' }),
      },
    );

    expect(response.status).toBe(401);
    expect(mockCanViewWebsiteSection).toHaveBeenCalledWith(
      { user: { id: 'user-1', isAdmin: false } },
      'site-2',
      'journeys',
    );
    expect(mockGetNavigationGraphEvents).not.toHaveBeenCalled();
  });

  it('returns aggregated graph and insights for authorized website requests', async () => {
    const startDate = new Date('2026-09-22T00:00:00Z');
    const endDate = new Date('2026-09-22T23:59:59Z');

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'user-1', isAdmin: true } },
      query: { startAt: +startDate, endAt: +endDate, eventMode: 'all' },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetQueryFilters.mockResolvedValue({ startDate, endDate, websiteId: 'site-1' });
    mockGetNavigationGraphEvents.mockResolvedValue([
      {
        sessionId: 'sess-1',
        visitId: 'v-1',
        createdAt: '2026-09-22T10:00:00Z',
        urlPath: '/',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
      {
        sessionId: 'sess-1',
        visitId: 'v-1',
        createdAt: '2026-09-22T10:00:15Z',
        urlPath: '/pricing',
        eventType: 1,
        device: 'desktop',
        browser: 'chrome',
      },
    ]);

    const response = await GET(
      new Request(
        `http://localhost/api/websites/site-1/journeys/master-graph?startAt=${+startDate}&endAt=${+endDate}`,
      ),
      {
        params: Promise.resolve({ websiteId: 'site-1' }),
      },
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.graph.summary.totalSessions).toBe(1);
    expect(body.graph.nodes).toHaveLength(2);
    expect(body.graph.edges).toHaveLength(1);
    expect(body.graph.edges[0].data.avgDurationMs).toBe(15000);
    expect(Array.isArray(body.insights)).toBe(true);
    expect(body.insights.length).toBeGreaterThan(0);
    expect(typeof body.generatedAt).toBe('string');
  });
});
