import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockGetQueryFilters = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockCanUpdateWebsite = vi.fn();
const mockRunMlCli = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
  getQueryFilters: (...args: unknown[]) => mockGetQueryFilters(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
  canUpdateWebsite: (...args: unknown[]) => mockCanUpdateWebsite(...args),
}));

vi.mock('@/lib/ml-bridge', () => ({
  runMlCli: (...args: unknown[]) => mockRunMlCli(...args),
}));

vi.mock('@/lib/ml-jobs', () => ({
  enqueueMlJob: vi.fn(),
  listWebsiteMlJobs: vi.fn().mockResolvedValue([]),
  upsertMlModelState: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/queries/sql/anomalies/sessionAnomalies', () => ({
  getWebsiteSessionTracesForML: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: vi.fn().mockResolvedValue([]),
    client: {
      mlPredictionSnapshot: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({}),
      },
      mlSessionProfile: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    },
  },
}));

describe('/api/websites/[websiteId]/ml/friction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized GET and train POST requests', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const res = await GET(new Request('http://localhost/api/websites/s1/ml/friction'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(res.status).toBe(401);

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      body: { action: 'train' },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(false);

    const postRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/friction', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(postRes.status).toBe(401);
  });

  it('returns friction report and runs evaluation benchmark', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetQueryFilters.mockResolvedValue({
      startDate: new Date(1000),
      endDate: new Date(2000),
    });
    mockRunMlCli.mockResolvedValue({ status: 'untrained', website_id: 's1' });

    const getRes = await GET(new Request('http://localhost/api/websites/s1/ml/friction'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(getRes.status).toBe(200);
    const body = await getRes.json();
    expect(body.methodologyNote).toContain('observed behavioral friction indicators');

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { action: 'evaluate' },
      error: null,
    });
    mockRunMlCli.mockResolvedValue({ f1_score: 0.85, roc_auc: 0.92 });

    const evalRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/friction', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(evalRes.status).toBe(200);
    const evalBody = await evalRes.json();
    expect(evalBody.evaluation.f1_score).toBe(0.85);
  });
});
