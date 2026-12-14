import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockGetQueryFilters = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockCanUpdateWebsite = vi.fn();
const mockGetWebsiteSessionAnomalies = vi.fn();
const mockGetWebsiteSessionTracesForML = vi.fn();
const mockUpsertWebsiteSessionAnomalies = vi.fn();
const mockRunMlCli = vi.fn();
const mockEnqueueMlJob = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
  getQueryFilters: (...args: unknown[]) => mockGetQueryFilters(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
  canUpdateWebsite: (...args: unknown[]) => mockCanUpdateWebsite(...args),
}));

vi.mock('@/queries/sql/anomalies/sessionAnomalies', () => ({
  getWebsiteSessionAnomalies: (...args: unknown[]) => mockGetWebsiteSessionAnomalies(...args),
  getWebsiteSessionTracesForML: (...args: unknown[]) => mockGetWebsiteSessionTracesForML(...args),
  upsertWebsiteSessionAnomalies: (...args: unknown[]) => mockUpsertWebsiteSessionAnomalies(...args),
}));

vi.mock('@/lib/ml-bridge', () => ({
  runMlCli: (...args: unknown[]) => mockRunMlCli(...args),
}));

vi.mock('@/lib/ml-jobs', () => ({
  enqueueMlJob: (...args: unknown[]) => mockEnqueueMlJob(...args),
  listWebsiteMlJobs: vi.fn().mockResolvedValue([]),
  upsertMlModelState: vi.fn().mockResolvedValue(undefined),
}));

describe('/api/websites/[websiteId]/anomalies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized GET and POST requests to prevent cross-website leakage', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const getRes = await GET(
      new Request('http://localhost/api/websites/site-2/anomalies?startAt=1000&endAt=2000'),
      { params: Promise.resolve({ websiteId: 'site-2' }) },
    );
    expect(getRes.status).toBe(401);
    expect(mockGetWebsiteSessionAnomalies).not.toHaveBeenCalled();

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      body: { action: 'train' },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(false);

    const postRes = await POST(
      new Request('http://localhost/api/websites/site-2/anomalies', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 'site-2' }) },
    );
    expect(postRes.status).toBe(401);
  });

  it('returns stored anomalies and model status on authorized GET', async () => {
    const startDate = new Date('2026-10-01T00:00:00Z');
    const endDate = new Date('2026-10-02T00:00:00Z');

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      query: { startAt: +startDate, endAt: +endDate, classification: 'all' },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetQueryFilters.mockResolvedValue({ startDate, endDate });
    mockGetWebsiteSessionAnomalies.mockResolvedValue({
      records: [],
      summary: {
        totalAnalyzed: 0,
        unusualCount: 0,
        normalCount: 0,
        anomalyPercentage: 0,
        lastAnalyzedAt: null,
        scoreDistribution: [],
      },
    });
    mockRunMlCli.mockResolvedValue({ status: 'untrained', website_id: 'site-1' });

    const res = await GET(
      new Request(
        `http://localhost/api/websites/site-1/anomalies?startAt=${+startDate}&endAt=${+endDate}`,
      ),
      { params: Promise.resolve({ websiteId: 'site-1' }) },
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.modelStatus.status).toBe('untrained');
  });

  it('runs batch ML analysis and persists results on authorized POST analyze', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { action: 'analyze' },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetWebsiteSessionTracesForML.mockResolvedValue([
      {
        sessionId: 'sess-1',
        events: [{ createdAt: '2026-10-01T10:00:00Z', urlPath: '/', eventType: 1 }],
      },
    ]);
    mockRunMlCli.mockResolvedValue({
      status: 'ok',
      model_version: 'iforest-v1',
      analyzed_at: '2026-10-01T12:00:00Z',
      inference_latency_ms: 4.5,
      predictions: [
        {
          session_id: 'sess-1',
          website_id: 'site-1',
          model_version: 'iforest-v1',
          anomaly_score: 0.78,
          classification: 'unusual',
          observations: ['Navigation frequency exceeds baseline'],
          features: { events_per_minute: 25 },
          analyzed_at: '2026-10-01T12:00:00Z',
        },
      ],
    });
    mockUpsertWebsiteSessionAnomalies.mockResolvedValue(1);

    const res = await POST(
      new Request('http://localhost/api/websites/site-1/anomalies', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 'site-1' }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.analyzedCount).toBe(1);
    expect(body.modelVersion).toBe('iforest-v1');
    expect(mockUpsertWebsiteSessionAnomalies).toHaveBeenCalledTimes(1);
  });

  it('queues background training jobs without blocking HTTP requests', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { action: 'train', background: true },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(true);
    mockEnqueueMlJob.mockResolvedValue({
      id: 'job-bg-1',
      websiteId: 'site-1',
      modelType: 'anomaly_detection',
      action: 'train',
      status: 'queued',
    });

    const res = await POST(
      new Request('http://localhost/api/websites/site-1/anomalies', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 'site-1' }) },
    );
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body.status).toBe('queued');
    expect(body.job.id).toBe('job-bg-1');
  });
});
