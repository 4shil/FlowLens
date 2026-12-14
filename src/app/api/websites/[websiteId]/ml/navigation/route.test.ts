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

describe('/api/websites/[websiteId]/ml/navigation', () => {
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

    const res = await GET(new Request('http://localhost/api/websites/s1/ml/navigation'), {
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
      new Request('http://localhost/api/websites/s1/ml/navigation', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(postRes.status).toBe(401);
  });

  it('returns node-level Markov predictions when currentNode is supplied', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      query: { startAt: 1000, endAt: 2000, currentNode: 'page:/', topK: 3 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockRunMlCli.mockResolvedValue({
      status: 'ok',
      current_node: 'page:/',
      predictions: [{ target_node: 'page:/pricing', target_label: '/pricing', probability: 0.6 }],
    });

    const res = await GET(
      new Request('http://localhost/api/websites/s1/ml/navigation?currentNode=page:/'),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.predictions).toHaveLength(1);
    expect(body.predictions[0].target_label).toBe('/pricing');
  });
});
