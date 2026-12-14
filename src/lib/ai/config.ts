import { z } from 'zod';
import { getAppSecret } from '@/lib/app-secret';
import { decrypt, encrypt } from '@/lib/crypto';
import prisma from '@/lib/prisma';

export const AI_CONFIG_SETTING_KEY = 'flowlens.ai.config';

export type AiProviderPreset = 'openai' | 'openrouter' | 'deepseek' | 'local' | 'custom';

export const AI_PROVIDER_PRESETS: Record<
  AiProviderPreset,
  { label: string; baseUrl: string; defaultModel: string; requiresKey: boolean }
> = {
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresKey: true,
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresKey: true,
  },
  local: {
    label: 'Local OpenAI-Compatible (Ollama / LM Studio / vLLM)',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'llama3.1:8b',
    requiresKey: false,
  },
  custom: {
    label: 'Custom OpenAI-Compatible Endpoint',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
  },
};

export interface StoredAiConfig {
  enabled: boolean;
  providerPreset: AiProviderPreset;
  baseUrl: string;
  model: string;
  encryptedApiKey: string;
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
  dailyRequestBudget: number;
  dailyTokenBudget: number;
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  updatedAt: string;
}

export interface DecryptedAiConfig extends Omit<StoredAiConfig, 'encryptedApiKey'> {
  apiKey: string;
  hasApiKey: boolean;
}

export interface PublicAiConfig {
  enabled: boolean;
  configured: boolean;
  providerPreset: AiProviderPreset;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
  dailyRequestBudget: number;
  dailyTokenBudget: number;
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  updatedAt: string | null;
}

export const aiConfigUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  providerPreset: z.enum(['openai', 'openrouter', 'deepseek', 'local', 'custom']).optional(),
  baseUrl: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(
      val => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Base URL must be a valid http:// or https:// URL' },
    )
    .optional(),
  model: z.string().trim().min(1).max(200).optional(),
  apiKey: z.string().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  maxTokens: z.coerce.number().int().min(128).max(16384).optional(),
  temperature: z.coerce.number().min(0).max(2).optional(),
  timeoutMs: z.coerce.number().int().min(5000).max(120000).optional(),
  dailyRequestBudget: z.coerce.number().int().min(1).max(10000).optional(),
  dailyTokenBudget: z.coerce.number().int().min(1000).max(50000000).optional(),
  promptPricePer1M: z.coerce.number().min(0).max(1000).nullable().optional(),
  completionPricePer1M: z.coerce.number().min(0).max(1000).nullable().optional(),
});

export function maskApiKey(key: string): string {
  const trimmed = (key || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

const DEFAULT_STORED_CONFIG: StoredAiConfig = {
  enabled: false,
  providerPreset: 'openai',
  baseUrl: AI_PROVIDER_PRESETS.openai.baseUrl,
  model: AI_PROVIDER_PRESETS.openai.defaultModel,
  encryptedApiKey: '',
  maxTokens: 1400,
  temperature: 0.2,
  timeoutMs: 45000,
  dailyRequestBudget: 200,
  dailyTokenBudget: 500000,
  promptPricePer1M: null,
  completionPricePer1M: null,
  updatedAt: '',
};

export async function getStoredAiConfig(): Promise<StoredAiConfig> {
  const row = await prisma.client.appSetting?.findUnique({
    where: { key: AI_CONFIG_SETTING_KEY },
  });
  if (!row?.value) {
    return { ...DEFAULT_STORED_CONFIG };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<StoredAiConfig>;
    return {
      ...DEFAULT_STORED_CONFIG,
      ...parsed,
      baseUrl: parsed.baseUrl ? normalizeBaseUrl(parsed.baseUrl) : DEFAULT_STORED_CONFIG.baseUrl,
    };
  } catch {
    return { ...DEFAULT_STORED_CONFIG };
  }
}

export async function getDecryptedAiConfig(): Promise<DecryptedAiConfig> {
  const stored = await getStoredAiConfig();
  let apiKey = '';
  if (stored.encryptedApiKey) {
    try {
      apiKey = decrypt(stored.encryptedApiKey, getAppSecret());
    } catch {
      apiKey = '';
    }
  }
  const { encryptedApiKey: _hidden, ...rest } = stored;
  return {
    ...rest,
    apiKey,
    hasApiKey: Boolean(apiKey),
  };
}

export function isAiReady(config: Pick<DecryptedAiConfig, 'enabled' | 'baseUrl' | 'model' | 'providerPreset' | 'hasApiKey'>): boolean {
  if (!config.enabled || !config.baseUrl || !config.model) {
    return false;
  }
  if (config.providerPreset !== 'local' && !config.hasApiKey) {
    return false;
  }
  return true;
}

export function toPublicAiConfig(config: DecryptedAiConfig): PublicAiConfig {
  return {
    enabled: config.enabled,
    configured: isAiReady(config),
    providerPreset: config.providerPreset,
    baseUrl: config.baseUrl,
    model: config.model,
    hasApiKey: config.hasApiKey,
    maskedApiKey: config.hasApiKey ? maskApiKey(config.apiKey) : '',
    maxTokens: config.maxTokens,
    temperature: config.temperature,
    timeoutMs: config.timeoutMs,
    dailyRequestBudget: config.dailyRequestBudget,
    dailyTokenBudget: config.dailyTokenBudget,
    promptPricePer1M: config.promptPricePer1M,
    completionPricePer1M: config.completionPricePer1M,
    updatedAt: config.updatedAt || null,
  };
}

export async function saveAiConfig(
  input: z.infer<typeof aiConfigUpdateSchema>,
): Promise<PublicAiConfig> {
  const current = await getStoredAiConfig();
  let encryptedApiKey = current.encryptedApiKey;

  if (input.clearApiKey) {
    encryptedApiKey = '';
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    encryptedApiKey = encrypt(input.apiKey.trim(), getAppSecret());
  }

  const nextPreset = input.providerPreset ?? current.providerPreset;
  const nextStored: StoredAiConfig = {
    enabled: input.enabled ?? current.enabled,
    providerPreset: nextPreset,
    baseUrl: normalizeBaseUrl(input.baseUrl ?? current.baseUrl),
    model: (input.model ?? current.model).trim(),
    encryptedApiKey,
    maxTokens: input.maxTokens ?? current.maxTokens,
    temperature: input.temperature ?? current.temperature,
    timeoutMs: input.timeoutMs ?? current.timeoutMs,
    dailyRequestBudget: input.dailyRequestBudget ?? current.dailyRequestBudget,
    dailyTokenBudget: input.dailyTokenBudget ?? current.dailyTokenBudget,
    promptPricePer1M:
      input.promptPricePer1M !== undefined ? input.promptPricePer1M : current.promptPricePer1M,
    completionPricePer1M:
      input.completionPricePer1M !== undefined
        ? input.completionPricePer1M
        : current.completionPricePer1M,
    updatedAt: new Date().toISOString(),
  };

  await prisma.client.appSetting.upsert({
    where: { key: AI_CONFIG_SETTING_KEY },
    create: { key: AI_CONFIG_SETTING_KEY, value: JSON.stringify(nextStored) },
    update: { value: JSON.stringify(nextStored) },
  });

  const decrypted = await getDecryptedAiConfig();
  return toPublicAiConfig(decrypted);
}
