import { type DecryptedAiConfig, isAiReady, normalizeBaseUrl } from './config';
import { estimateTokenCount } from './rate-limit';

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>;
  };
}

export interface OpenAiChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

export interface ChatCompletionResult {
  content: string;
  toolCalls: Array<{ id: string; name: string; arguments: string }>;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number };
  latencyMs: number;
  model: string;
  finishReason: string | null;
}

/** Ensures API keys and Bearer credentials never appear in UI messages or server logs. */
export function scrubSensitiveStrings(message: string, apiKey?: string): string {
  let clean = String(message || 'Unknown external AI request error');
  if (apiKey && apiKey.trim().length > 4) {
    clean = clean.split(apiKey.trim()).join('[REDACTED_API_KEY]');
  }
  clean = clean.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  clean = clean.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, 'sk-[REDACTED]');
  return clean;
}

function buildHeaders(config: Pick<DecryptedAiConfig, 'apiKey' | 'providerPreset'>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  if (config.providerPreset === 'openrouter') {
    headers['HTTP-Referer'] = 'https://flowlens.local';
    headers['X-Title'] = 'FlowLens Behavioural Intelligence';
  }
  return headers;
}

export async function callAiChatCompletion(
  config: DecryptedAiConfig,
  params: {
    messages: OpenAiChatMessage[];
    tools?: OpenAiToolDefinition[];
    toolChoice?: 'auto' | 'none';
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
    responseFormat?: { type: 'json_object' | 'text' };
  },
): Promise<ChatCompletionResult> {
  if (!isAiReady(config)) {
    throw new Error('External AI provider is not enabled or missing required credentials.');
  }

  const endpoint = `${normalizeBaseUrl(config.baseUrl)}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), config.timeoutMs);

  const abortFromCaller = () => controller.abort(params.signal?.reason || new Error('Cancelled'));
  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(timer);
      throw new Error('Request cancelled by caller.');
    }
    params.signal.addEventListener('abort', abortFromCaller, { once: true });
  }

  const t0 = performance.now();
  try {
    const body: Record<string, any> = {
      model: config.model,
      messages: params.messages,
      max_tokens: params.maxTokens ?? config.maxTokens,
      temperature: params.temperature ?? config.temperature,
      stream: false,
    };
    if (params.tools && params.tools.length > 0) {
      body.tools = params.tools;
      body.tool_choice = params.toolChoice ?? 'auto';
    }
    if (params.responseFormat) {
      body.response_format = params.responseFormat;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await res.text();
    if (!res.ok) {
      throw new Error(
        `Provider HTTP ${res.status}: ${scrubSensitiveStrings(text.slice(0, 320), config.apiKey)}`,
      );
    }

    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Provider returned invalid JSON response.');
    }

    const choice = data?.choices?.[0];
    const msg = choice?.message || {};
    const content = typeof msg.content === 'string' ? msg.content : '';
    const toolCalls = Array.isArray(msg.tool_calls)
      ? msg.tool_calls.map((tc: any, idx: number) => ({
          id: String(tc.id || `call_${idx}`),
          name: String(tc.function?.name || ''),
          arguments: String(tc.function?.arguments || '{}'),
        }))
      : [];

    const estPrompt = params.messages.reduce(
      (sum, m) => sum + estimateTokenCount(typeof m.content === 'string' ? m.content : ''),
      0,
    );
    const estComp = estimateTokenCount(content);
    const usage = {
      promptTokens: Number(data?.usage?.prompt_tokens ?? estPrompt),
      completionTokens: Number(data?.usage?.completion_tokens ?? estComp),
      totalTokens: Number(data?.usage?.total_tokens ?? estPrompt + estComp),
    };

    return {
      content,
      toolCalls,
      usage,
      latencyMs: performance.now() - t0,
      model: String(data?.model || config.model),
      finishReason: choice?.finish_reason ? String(choice.finish_reason) : null,
    };
  } catch (err) {
    throw new Error(scrubSensitiveStrings(err instanceof Error ? err.message : String(err), config.apiKey));
  } finally {
    clearTimeout(timer);
    if (params.signal) {
      params.signal.removeEventListener('abort', abortFromCaller);
    }
  }
}

export async function streamAiChatCompletion(
  config: DecryptedAiConfig,
  params: {
    messages: OpenAiChatMessage[];
    tools?: OpenAiToolDefinition[];
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
    onDelta?: (deltaText: string) => void | Promise<void>;
  },
): Promise<ChatCompletionResult> {
  if (!isAiReady(config)) {
    throw new Error('External AI provider is not enabled or missing required credentials.');
  }

  const endpoint = `${normalizeBaseUrl(config.baseUrl)}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Streaming request timed out')), config.timeoutMs);

  const abortFromCaller = () => controller.abort(params.signal?.reason || new Error('Cancelled'));
  if (params.signal) {
    if (params.signal.aborted) {
      clearTimeout(timer);
      throw new Error('Request cancelled by caller.');
    }
    params.signal.addEventListener('abort', abortFromCaller, { once: true });
  }

  const t0 = performance.now();
  try {
    const body: Record<string, any> = {
      model: config.model,
      messages: params.messages,
      max_tokens: params.maxTokens ?? config.maxTokens,
      temperature: params.temperature ?? config.temperature,
      stream: true,
    };
    if (params.tools && params.tools.length > 0) {
      body.tools = params.tools;
      body.tool_choice = 'auto';
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(
        `Provider HTTP ${res.status}: ${scrubSensitiveStrings(errText.slice(0, 320), config.apiKey)}`,
      );
    }

    if (!res.body) {
      throw new Error('Provider returned an empty stream body.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let resolvedModel = config.model;
    let finishReason: string | null = null;
    let reportedUsage: { promptTokens: number; completionTokens: number; totalTokens: number } | null = null;
    const toolAcc = new Map<number, { id: string; name: string; arguments: string }>();

    const processLine = async (line: string) => {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) return;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') return;
      let chunk: any;
      try {
        chunk = JSON.parse(payload);
      } catch {
        return;
      }
      if (chunk?.model) resolvedModel = String(chunk.model);
      if (chunk?.usage) {
        reportedUsage = {
          promptTokens: Number(chunk.usage.prompt_tokens || 0),
          completionTokens: Number(chunk.usage.completion_tokens || 0),
          totalTokens: Number(chunk.usage.total_tokens || 0),
        };
      }
      const choice = chunk?.choices?.[0];
      if (!choice) return;
      if (choice.finish_reason) finishReason = String(choice.finish_reason);
      const delta = choice.delta || {};
      if (typeof delta.content === 'string' && delta.content.length > 0) {
        content += delta.content;
        if (params.onDelta) {
          await params.onDelta(delta.content);
        }
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const idx = Number(tc.index ?? 0);
          const existing = toolAcc.get(idx) || {
            id: String(tc.id || `call_${idx}`),
            name: '',
            arguments: '',
          };
          if (tc.id) existing.id = String(tc.id);
          if (tc.function?.name) existing.name += String(tc.function.name);
          if (tc.function?.arguments) existing.arguments += String(tc.function.arguments);
          toolAcc.set(idx, existing);
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        await processLine(line);
      }
    }
    if (buffer.trim()) {
      await processLine(buffer);
    }

    const estPrompt = params.messages.reduce(
      (sum, m) => sum + estimateTokenCount(typeof m.content === 'string' ? m.content : ''),
      0,
    );
    const estComp = estimateTokenCount(content);

    return {
      content,
      toolCalls: Array.from(toolAcc.values()),
      usage: reportedUsage ?? {
        promptTokens: estPrompt,
        completionTokens: estComp,
        totalTokens: estPrompt + estComp,
      },
      latencyMs: performance.now() - t0,
      model: resolvedModel,
      finishReason,
    };
  } catch (err) {
    throw new Error(scrubSensitiveStrings(err instanceof Error ? err.message : String(err), config.apiKey));
  } finally {
    clearTimeout(timer);
    if (params.signal) {
      params.signal.removeEventListener('abort', abortFromCaller);
    }
  }
}

export async function testAiConnection(
  config: DecryptedAiConfig,
): Promise<{
  ok: boolean;
  latencyMs: number;
  model: string;
  reply?: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  error?: string;
}> {
  const t0 = performance.now();
  try {
    const result = await callAiChatCompletion(
      { ...config, enabled: true },
      {
        messages: [
          {
            role: 'user',
            content: 'Reply with OK and nothing else to confirm API connectivity.',
          },
        ],
        maxTokens: 24,
        temperature: 0,
      },
    );
    return {
      ok: true,
      latencyMs: Math.round(result.latencyMs),
      model: result.model,
      reply: result.content.slice(0, 120),
      usage: result.usage,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - t0),
      model: config.model,
      error: scrubSensitiveStrings(err instanceof Error ? err.message : String(err), config.apiKey),
    };
  }
}
