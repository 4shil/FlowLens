import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockGetQueryFilters = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockUpsert = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
  getQueryFilters: (...args: unknown[]) => mockGetQueryFilters(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
}));

vi.mock('@/lib/ml-jobs', () => ({
  fetchAllModelsStatus: vi.fn(async () => ({
    models: [{ model_type: 'anomaly_detection', status: 'trained', model_version: 'iforest-v1', is_preliminary: false }],
  })),
}));

vi.mock('@/queries/sql/anomalies/sessionAnomalies', () => ({
  getWebsiteSessionAnomalies: vi.fn(async () => ({
    records: [{ sessionId: 's-1', anomalyScore: 0.9, classification: 'unusual', observations: ['Fast pace'] }],
    summary: {
      totalAnalyzed: 50,
      unusualCount: 10,
      normalCount: 40,
      anomalyPercentage: 20,
      patternBreakdown: [{ type: 'rapid', label: 'Rapid', count: 5 }],
      timeline: [],
    },
  })),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      mlPredictionSnapshot: { findMany: vi.fn(async () => []) },
      aiInsightState: {
        findMany: vi.fn(async () => [{ findingKey: 'finding-anomalies', status: 'bookmarked', note: null }]),
        upsert: (...args: unknown[]) => mockUpsert(...args),
      },
    },
  },
}));

describe('/api/websites/[websiteId]/ai/insights', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetQueryFilters.mockResolvedValue({
      startDate: new Date('2026-10-01T00:00:00Z'),
      endDate: new Date('2026-10-07T23:59:59Z'),
    });
  });

  it('deduplicates insights, merges bookmark state, and separates facts from predictions & interpretation', async () => {
    mockParseRequest.mockResolvedValue({ auth: { user: { id: 'admin' } }, query: {}, error: null });
    const res = await GET(new Request('http://localhost/api/websites/s1/ai/insights'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    const keys = json.insights.map((i: any) => i.findingKey);
    expect(new Set(keys).size).toBe(keys.length);
    const anom = json.insights.find((i: any) => i.findingKey === 'finding-anomalies');
    expect(anom.status).toBe('bookmarked');
    expect(anom.measuredFacts).toBeTruthy();
    expect(anom.modelPredictions).toBeTruthy();
    expect(anom.interpretation).toBeTruthy();
  });

  it('persists dismiss and bookmark mutations', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'admin' } },
      body: { findingKey: 'finding-anomalies', action: 'dismiss' },
      error: null,
    });
    mockUpsert.mockResolvedValue({ findingKey: 'finding-anomalies', status: 'dismissed' });
    const res = await POST(new Request('http://localhost/api/websites/s1/ai/insights', { method: 'POST' }), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(res.status).toBe(200);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });
});
