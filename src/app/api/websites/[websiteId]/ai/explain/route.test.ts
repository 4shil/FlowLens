import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const mockParseRequest = vi.fn();
const mockCanViewWebsiteSection = vi.fn();
const mockGetDecryptedAiConfig = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: (...args: unknown[]) => mockCanViewWebsiteSection(...args),
}));

vi.mock('@/lib/ai/config', () => ({
  getDecryptedAiConfig: (...args: unknown[]) => mockGetDecryptedAiConfig(...args),
  isAiReady: (c: any) => Boolean(c?.enabled && c?.hasApiKey),
}));

vi.mock('@/lib/ai/rate-limit', () => ({
  checkAiBudgetAndRateLimit: vi.fn(async () => ({ allowed: true })),
  recordAiUsage: vi.fn(async () => ({ promptTokens: 10, completionTokens: 10, totalTokens: 20, estimatedCostUsd: null })),
}));

describe('/api/websites/[websiteId]/ai/explain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthorized access and provides deterministic explanation when external AI is unconfigured', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1', isAdmin: false } },
      body: { contextType: 'friction', data: { page: { page: '/checkout', friction_score: 70, loop_hits: 3, repeat_hits: 2, error_hits: 1 } } },
      error: null,
    });
    mockCanViewWebsiteSection.mockResolvedValue(false);

    const unauth = await POST(new Request('http://localhost/api/websites/s1/ai/explain', { method: 'POST' }), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(unauth.status).toBe(401);

    mockCanViewWebsiteSection.mockResolvedValue(true);
    mockGetDecryptedAiConfig.mockResolvedValue({ enabled: false, hasApiKey: false });

    const ok = await POST(new Request('http://localhost/api/websites/s1/ai/explain', { method: 'POST' }), {
      params: Promise.resolve({ websiteId: 's1' }),
    });
    expect(ok.status).toBe(200);
    const json = await ok.json();
    expect(json.explanation.mode).toBe('deterministic');
    expect(json.explanation.facts).toContain('/checkout');
    expect(json.explanation.interpretation).toMatch(/rather than confirmed/i);
  });
});
