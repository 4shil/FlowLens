import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import type { DecryptedAiConfig } from './config';

export interface AiBudgetCheckResult {
  allowed: boolean;
  reason?: string;
  todayRequests: number;
  todayTokens: number;
  dailyRequestBudget: number;
  dailyTokenBudget: number;
}

const MINUTE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_MINUTE = 25;
const recentTimestamps: number[] = [];

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function computeEstimatedCostUsd(
  promptTokens: number,
  completionTokens: number,
  promptPricePer1M: number | null,
  completionPricePer1M: number | null,
): number | null {
  if (promptPricePer1M == null && completionPricePer1M == null) {
    return null;
  }
  const pCost = ((promptTokens || 0) / 1_000_000) * (promptPricePer1M ?? 0);
  const cCost = ((completionTokens || 0) / 1_000_000) * (completionPricePer1M ?? 0);
  return Math.round((pCost + cCost) * 1_000_000) / 1_000_000;
}

export async function checkAiBudgetAndRateLimit(
  config: Pick<DecryptedAiConfig, 'dailyRequestBudget' | 'dailyTokenBudget'>,
  { skipRateWindow = false }: { skipRateWindow?: boolean } = {},
): Promise<AiBudgetCheckResult> {
  const now = Date.now();
  if (!skipRateWindow) {
    while (recentTimestamps.length > 0 && now - recentTimestamps[0] > MINUTE_WINDOW_MS) {
      recentTimestamps.shift();
    }
    if (recentTimestamps.length >= MAX_REQUESTS_PER_MINUTE) {
      return {
        allowed: false,
        reason: `Per-minute AI request limit (${MAX_REQUESTS_PER_MINUTE}/min) reached. Please wait a few seconds.`,
        todayRequests: 0,
        todayTokens: 0,
        dailyRequestBudget: config.dailyRequestBudget,
        dailyTokenBudget: config.dailyTokenBudget,
      };
    }
  }

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);

  const agg = await prisma.client.aiUsageLedger.aggregate({
    where: { createdAt: { gte: dayStart } },
    _count: { id: true },
    _sum: { totalTokens: true },
  });

  const todayRequests = agg?._count?.id ?? 0;
  const todayTokens = agg?._sum?.totalTokens ?? 0;

  if (todayRequests >= config.dailyRequestBudget) {
    return {
      allowed: false,
      reason: `Daily external AI request budget (${config.dailyRequestBudget}) exhausted.`,
      todayRequests,
      todayTokens,
      dailyRequestBudget: config.dailyRequestBudget,
      dailyTokenBudget: config.dailyTokenBudget,
    };
  }

  if (todayTokens >= config.dailyTokenBudget) {
    return {
      allowed: false,
      reason: `Daily external AI token budget (${config.dailyTokenBudget.toLocaleString()}) exhausted.`,
      todayRequests,
      todayTokens,
      dailyRequestBudget: config.dailyRequestBudget,
      dailyTokenBudget: config.dailyTokenBudget,
    };
  }

  if (!skipRateWindow) {
    recentTimestamps.push(now);
  }

  return {
    allowed: true,
    todayRequests,
    todayTokens,
    dailyRequestBudget: config.dailyRequestBudget,
    dailyTokenBudget: config.dailyTokenBudget,
  };
}

export async function recordAiUsage(entry: {
  websiteId?: string | null;
  provider: string;
  model: string;
  kind: 'chat' | 'briefing' | 'explain' | 'test';
  promptTokens: number;
  completionTokens: number;
  totalTokens?: number;
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  latencyMs: number;
}) {
  const totalTokens = entry.totalTokens ?? entry.promptTokens + entry.completionTokens;
  const estimatedCostUsd = computeEstimatedCostUsd(
    entry.promptTokens,
    entry.completionTokens,
    entry.promptPricePer1M,
    entry.completionPricePer1M,
  );

  await prisma.client.aiUsageLedger.create({
    data: {
      id: crypto.randomUUID(),
      websiteId: entry.websiteId || null,
      provider: entry.provider,
      model: entry.model,
      kind: entry.kind,
      promptTokens: entry.promptTokens,
      completionTokens: entry.completionTokens,
      totalTokens,
      estimatedCostUsd,
      latencyMs: Math.round(entry.latencyMs * 100) / 100,
    },
  });

  return { promptTokens: entry.promptTokens, completionTokens: entry.completionTokens, totalTokens, estimatedCostUsd };
}

export async function getAiUsageSummary(websiteId?: string) {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const monthStart = new Date(Date.UTC(dayStart.getUTCFullYear(), dayStart.getUTCMonth(), 1));

  const whereScope = websiteId ? { websiteId } : {};

  const [todayAgg, monthAgg, recent] = await Promise.all([
    prisma.client.aiUsageLedger.aggregate({
      where: { ...whereScope, createdAt: { gte: dayStart } },
      _count: { id: true },
      _sum: { promptTokens: true, completionTokens: true, totalTokens: true, estimatedCostUsd: true },
    }),
    prisma.client.aiUsageLedger.aggregate({
      where: { ...whereScope, createdAt: { gte: monthStart } },
      _count: { id: true },
      _sum: { promptTokens: true, completionTokens: true, totalTokens: true, estimatedCostUsd: true },
    }),
    prisma.client.aiUsageLedger.findMany({
      where: whereScope,
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
  ]);

  return {
    today: {
      requests: todayAgg?._count?.id ?? 0,
      promptTokens: todayAgg?._sum?.promptTokens ?? 0,
      completionTokens: todayAgg?._sum?.completionTokens ?? 0,
      totalTokens: todayAgg?._sum?.totalTokens ?? 0,
      estimatedCostUsd: Math.round((todayAgg?._sum?.estimatedCostUsd ?? 0) * 1_000_000) / 1_000_000,
    },
    month: {
      requests: monthAgg?._count?.id ?? 0,
      totalTokens: monthAgg?._sum?.totalTokens ?? 0,
      estimatedCostUsd: Math.round((monthAgg?._sum?.estimatedCostUsd ?? 0) * 1_000_000) / 1_000_000,
    },
    recent,
  };
}
