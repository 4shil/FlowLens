import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const mockParseRequest = vi.fn();
const mockGetQueryFilters = vi.fn();
const mockCanViewWebsiteSection = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
  getQueryFilters: (...args: unknown[]) => mockGetQueryFilters(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
}));

vi.mock('@/queries/sql/anomalies/sessionAnomalies', () => ({
  getWebsiteSessionAnomalies: vi.fn().mockResolvedValue({
    records: [],
    summary: {
      totalAnalyzed: 0,
      unusualCount: 0,
      normalCount: 0,
      anomalyPercentage: 0,
      lastAnalyzedAt: null,
      scoreDistribution: [],
      patternBreakdown: [],
      timeline: [],
    },
  }),
}));

vi.mock('@/lib/ml-jobs', () => ({
  fetchAllModelsStatus: vi.fn().mockResolvedValue({ models: [], jobs: [] }),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      mlPredictionSnapshot: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      appSetting: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      aiBriefingCache: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    },
  },
}));

describe('/api/websites/[websiteId]/ml/overview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized GET and returns unified intelligence payload when authorized', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const unauth = await GET(new Request('http://localhost/api/websites/s1/ml/overview'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(unauth.status).toBe(401);

    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetQueryFilters.mockResolvedValue({
      startDate: new Date(1000),
      endDate: new Date(2000),
    });

    const okRes = await GET(new Request('http://localhost/api/websites/s1/ml/overview'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.health.status).toBe('insufficient_data');
    expect(Array.isArray(body.findings)).toBe(true);
  });
});
