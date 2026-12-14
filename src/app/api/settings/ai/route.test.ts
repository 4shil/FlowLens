import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockGetDecryptedAiConfig = vi.fn();
const mockSaveAiConfig = vi.fn();
const mockGetAiUsageSummary = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
}));

vi.mock('@/lib/ai/config', () => ({
  AI_PROVIDER_PRESETS: { openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', requiresKey: true } },
  aiConfigUpdateSchema: {},
  getDecryptedAiConfig: (...args: unknown[]) => mockGetDecryptedAiConfig(...args),
  saveAiConfig: (...args: unknown[]) => mockSaveAiConfig(...args),
  toPublicAiConfig: (cfg: any) => ({
    enabled: cfg.enabled,
    configured: Boolean(cfg.enabled && cfg.hasApiKey),
    providerPreset: cfg.providerPreset,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    hasApiKey: cfg.hasApiKey,
    maskedApiKey: cfg.hasApiKey ? 'sk-t••••abcd' : '',
    maxTokens: cfg.maxTokens,
    temperature: cfg.temperature,
    timeoutMs: cfg.timeoutMs,
    dailyRequestBudget: cfg.dailyRequestBudget,
    dailyTokenBudget: cfg.dailyTokenBudget,
    promptPricePer1M: cfg.promptPricePer1M,
    completionPricePer1M: cfg.completionPricePer1M,
    updatedAt: cfg.updatedAt || null,
  }),
}));

vi.mock('@/lib/ai/rate-limit', () => ({
  getAiUsageSummary: (...args: unknown[]) => mockGetAiUsageSummary(...args),
}));

describe('/api/settings/ai', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects non-admin users', async () => {
    mockParseRequest.mockResolvedValue({ auth: { user: { id: 'u1', isAdmin: false } }, error: null });
    const res = await GET(new Request('http://localhost/api/settings/ai'));
    expect(res.status).toBe(401);
  });

  it('returns masked config without leaking raw API key for admins', async () => {
    mockParseRequest.mockResolvedValue({ auth: { user: { id: 'admin', isAdmin: true } }, error: null });
    mockGetDecryptedAiConfig.mockResolvedValue({
      enabled: true,
      providerPreset: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test-secret-abcd',
      hasApiKey: true,
      maxTokens: 1400,
      temperature: 0.2,
      timeoutMs: 45000,
      dailyRequestBudget: 200,
      dailyTokenBudget: 500000,
      promptPricePer1M: null,
      completionPricePer1M: null,
      updatedAt: '2026-12-09T10:00:00Z',
    });
    mockGetAiUsageSummary.mockResolvedValue({ today: { requests: 1, totalTokens: 50 }, month: { requests: 1, totalTokens: 50 }, recent: [] });

    const res = await GET(new Request('http://localhost/api/settings/ai'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.config.maskedApiKey).toBe('sk-t••••abcd');
    expect(JSON.stringify(json)).not.toContain('sk-test-secret-abcd');
  });

  it('saves updated settings for admin users', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'admin', isAdmin: true } },
      body: { enabled: true, model: 'gpt-4o-mini', apiKey: 'sk-new-key-9999' },
      error: null,
    });
    mockSaveAiConfig.mockResolvedValue({ enabled: true, configured: true, model: 'gpt-4o-mini', maskedApiKey: 'sk-n••••9999' });
    mockGetAiUsageSummary.mockResolvedValue({ today: { requests: 0, totalTokens: 0 }, month: { requests: 0, totalTokens: 0 }, recent: [] });

    const res = await POST(new Request('http://localhost/api/settings/ai', { method: 'POST' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.config.model).toBe('gpt-4o-mini');
    expect(mockSaveAiConfig).toHaveBeenCalledTimes(1);
  });
});
