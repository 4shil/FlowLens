import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maskApiKey, saveAiConfig, getDecryptedAiConfig, toPublicAiConfig } from './config';
import { scrubSensitiveStrings, streamAiChatCompletion } from './client';
import { computeEstimatedCostUsd } from './rate-limit';

const mockAppSettings = new Map<string, string>();

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      appSetting: {
        findUnique: vi.fn(async ({ where }: any) => {
          const val = mockAppSettings.get(where.key);
          return val !== undefined ? { key: where.key, value: val } : null;
        }),
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const val = mockAppSettings.has(where.key) ? update.value : create.value;
          mockAppSettings.set(where.key, val);
          return { key: where.key, value: val };
        }),
      },
      aiUsageLedger: {
        aggregate: vi.fn(async () => ({ _count: { id: 0 }, _sum: { totalTokens: 0 } })),
        create: vi.fn(async () => ({})),
        findMany: vi.fn(async () => []),
      },
    },
  },
}));

describe('Phase 1: AI config encryption, masking, cost, and SSE streaming', () => {
  const prevSecret = process.env.APP_SECRET;

  beforeEach(() => {
    process.env.APP_SECRET = 'test-flowlens-secret-key-32-chars-minimum!';
    mockAppSettings.clear();
  });

  afterEach(() => {
    process.env.APP_SECRET = prevSecret;
    vi.restoreAllMocks();
  });

  it('encrypts API key at rest and never exposes plaintext in public config', async () => {
    const pub = await saveAiConfig({
      enabled: true,
      providerPreset: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1/',
      model: 'openai/gpt-4o-mini',
      apiKey: 'sk-or-v1-supersecretkey9876',
    });

    const rawStored = mockAppSettings.get('flowlens.ai.config')!;
    expect(rawStored).not.toContain('sk-or-v1-supersecretkey9876');
    expect(pub.hasApiKey).toBe(true);
    expect(pub.maskedApiKey).toBe('sk-o••••9876');
    expect((pub as any).apiKey).toBeUndefined();
    expect(pub.configured).toBe(true);

    const decrypted = await getDecryptedAiConfig();
    expect(decrypted.apiKey).toBe('sk-or-v1-supersecretkey9876');
    expect(toPublicAiConfig(decrypted).maskedApiKey).toBe(maskApiKey('sk-or-v1-supersecretkey9876'));
  });

  it('scrubs API keys from provider errors and calculates cost accurately', () => {
    const scrubbed = scrubSensitiveStrings(
      '401 Unauthorized for key sk-test-1234567890abcdef and Bearer secret.token.value',
      'sk-test-1234567890abcdef',
    );
    expect(scrubbed).not.toContain('sk-test-1234567890abcdef');
    expect(scrubbed).not.toContain('secret.token.value');
    expect(computeEstimatedCostUsd(1000, 500, 0.15, 0.6)).toBeCloseTo(0.00045, 6);
  });

  it('parses OpenAI-compatible SSE streams with incremental text and tool calls', async () => {
    const encoder = new TextEncoder();
    const ssePayload = [
      'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"Hello "}}]}\n\n',
      'data: {"model":"gpt-4o-mini","choices":[{"delta":{"content":"FlowLens"}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"tc_1","function":{"name":"get_anomalies","arguments":"{\\"limit\\":5"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"}"}}]},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":40,"completion_tokens":12,"total_tokens":52}}\n\n',
      'data: [DONE]\n\n',
    ].join('');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        }),
      })),
    );

    const deltas: string[] = [];
    const res = await streamAiChatCompletion(
      {
        enabled: true,
        providerPreset: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-mock-key-12345',
        hasApiKey: true,
        maxTokens: 1000,
        temperature: 0.2,
        timeoutMs: 10000,
        dailyRequestBudget: 100,
        dailyTokenBudget: 100000,
        promptPricePer1M: null,
        completionPricePer1M: null,
        updatedAt: '',
      },
      {
        messages: [{ role: 'user', content: 'Analyze anomalies' }],
        onDelta: d => {
          deltas.push(d);
        },
      },
    );

    expect(deltas.join('')).toBe('Hello FlowLens');
    expect(res.content).toBe('Hello FlowLens');
    expect(res.toolCalls).toEqual([{ id: 'tc_1', name: 'get_anomalies', arguments: '{"limit":5}' }]);
    expect(res.usage.totalTokens).toBe(52);
  });
});
