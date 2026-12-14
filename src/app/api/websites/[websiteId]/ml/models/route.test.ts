import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockCanUpdateWebsite = vi.fn();
const mockFetchAllModelsStatus = vi.fn();
const mockEnqueueMlJob = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
  canUpdateWebsite: (...args: unknown[]) => mockCanUpdateWebsite(...args),
}));

vi.mock('@/lib/ml-jobs', () => ({
  fetchAllModelsStatus: (...args: unknown[]) => mockFetchAllModelsStatus(...args),
  enqueueMlJob: (...args: unknown[]) => mockEnqueueMlJob(...args),
  upsertMlModelState: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: { client: {}, transaction: vi.fn() },
}));

vi.mock('@/queries/sql/anomalies/sessionAnomalies', () => ({
  getWebsiteSessionTracesForML: vi.fn().mockResolvedValue([]),
  upsertWebsiteSessionAnomalies: vi.fn().mockResolvedValue(0),
}));

describe('/api/websites/[websiteId]/ml/models', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized GET and train POST requests', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const res = await GET(new Request('http://localhost/api/websites/s1/ml/models'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(res.status).toBe(401);

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      body: { modelType: 'anomaly_detection', action: 'train' },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(false);

    const postRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/models', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(postRes.status).toBe(401);
  });

  it('returns unified model statuses and enqueues background training', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockFetchAllModelsStatus.mockResolvedValue({
      models: [{ model_type: 'anomaly_detection', status: 'trained' }],
      jobs: [],
    });

    const getRes = await GET(new Request('http://localhost/api/websites/s1/ml/models'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.models).toHaveLength(1);

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { modelType: 'anomaly_detection', action: 'train', background: true },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(true);
    mockEnqueueMlJob.mockResolvedValue({
      id: 'job-1',
      websiteId: 's1',
      modelType: 'anomaly_detection',
      action: 'train',
      status: 'queued',
    });

    const postRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/models', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(postRes.status).toBe(202);
    const postBody = await postRes.json();
    expect(postBody.status).toBe('queued');
    expect(postBody.job.id).toBe('job-1');
  });
});
