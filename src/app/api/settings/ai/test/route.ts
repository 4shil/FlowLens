import {
  aiConfigUpdateSchema,
  getDecryptedAiConfig,
  normalizeBaseUrl,
} from '@/lib/ai/config';
import { testAiConnection } from '@/lib/ai/client';
import { recordAiUsage } from '@/lib/ai/rate-limit';
import { parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, aiConfigUpdateSchema);
  if (error) return error();
  if (!auth?.user?.isAdmin) {
    return unauthorized();
  }

  const stored = await getDecryptedAiConfig();
  const nextPreset = body.providerPreset ?? stored.providerPreset;
  const candidate = {
    ...stored,
    providerPreset: nextPreset,
    baseUrl: body.baseUrl ? normalizeBaseUrl(body.baseUrl) : stored.baseUrl,
    model: body.model ? body.model.trim() : stored.model,
    apiKey: body.clearApiKey
      ? ''
      : typeof body.apiKey === 'string' && body.apiKey.trim()
        ? body.apiKey.trim()
        : stored.apiKey,
    hasApiKey: body.clearApiKey
      ? false
      : Boolean((typeof body.apiKey === 'string' && body.apiKey.trim()) || stored.apiKey),
    maxTokens: body.maxTokens ?? stored.maxTokens,
    temperature: body.temperature ?? stored.temperature,
    timeoutMs: body.timeoutMs ?? stored.timeoutMs,
  };

  if (candidate.providerPreset !== 'local' && !candidate.hasApiKey) {
    return badRequest({ message: 'An API key is required for external cloud LLM providers.' });
  }

  const result = await testAiConnection(candidate);
  if (result.ok && result.usage) {
    await recordAiUsage({
      provider: candidate.providerPreset,
      model: result.model,
      kind: 'test',
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      totalTokens: result.usage.totalTokens,
      promptPricePer1M: candidate.promptPricePer1M,
      completionPricePer1M: candidate.completionPricePer1M,
      latencyMs: result.latencyMs,
    });
  }

  return json(result);
}
