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
      mlConversionGoal: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
          id: 'g-1',
          name: 'Order Complete',
          goalType: 'event',
          targetValue: 'complete_order',
          isActive: true,
        }),
      },
      mlSessionProfile: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    },
  },
}));

describe('/api/websites/[websiteId]/ml/conversion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized GET and goal creation', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      query: { startAt: 1000, endAt: 2000 },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const getRes = await GET(new Request('http://localhost/api/websites/s1/ml/conversion'), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(getRes.status).toBe(401);

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      body: { action: 'save_goal', name: 'Order', goalType: 'event', targetValue: 'complete_order' },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(false);

    const postRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/conversion', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(postRes.status).toBe(401);
  });

  it('creates conversion goals and runs benchmark evaluation', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { action: 'save_goal', name: 'Order Complete', goalType: 'event', targetValue: 'complete_order' },
      error: null,
    });
    mockCanUpdateWebsite.mockResolvedValue(true);

    const goalRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/conversion', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(goalRes.status).toBe(200);
    const goalBody = await goalRes.json();
    expect(goalBody.goal.targetValue).toBe('complete_order');

    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: true } },
      body: { action: 'evaluate' },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockRunMlCli.mockResolvedValue({ roc_auc: 0.91, brier_score: 0.08 });

    const evalRes = await POST(
      new Request('http://localhost/api/websites/s1/ml/conversion', { method: 'POST' }),
      { params: Promise.resolve({ websiteId: 's1' }) },
    );
    expect(evalRes.status).toBe(200);
    const evalBody = await evalRes.json();
    expect(evalBody.evaluation.roc_auc).toBe(0.91);
  });
});
