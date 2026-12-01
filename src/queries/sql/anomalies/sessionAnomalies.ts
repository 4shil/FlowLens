import { EVENT_TYPE } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import type { MlPrediction, MlSessionInput } from '@/lib/ml-bridge';
import prisma from '@/lib/prisma';

const DEFAULT_ML_EVENT_LIMIT = 8000;

export interface StoredSessionAnomalyRecord {
  id: string;
  websiteId: string;
  sessionId: string;
  modelVersion: string;
  anomalyScore: number;
  classification: string;
  observations: string[];
  features: Record<string, number> | null;
  analyzedAt: string;
  browser?: string | null;
  device?: string | null;
  os?: string | null;
  country?: string | null;
}

/**
 * Fetches bounded recent sessions + events for ML training or batch inference.
 */
export async function getWebsiteSessionTracesForML(
  websiteId: string,
  startDate: Date,
  endDate: Date,
  eventLimit = DEFAULT_ML_EVENT_LIMIT,
): Promise<MlSessionInput[]> {
  const safeLimit = Math.min(10000, Math.max(100, eventLimit));

  const rows = (await prisma.rawQuery(
    `
    select
      session_id as "sessionId",
      created_at as "createdAt",
      url_path as "urlPath",
      event_type as "eventType",
      event_name as "eventName"
    from website_event
    where website_id = {{websiteId::uuid}}
      and created_at between {{startDate}} and {{endDate}}
      and event_type != ${EVENT_TYPE.performance}
    order by created_at desc
    limit {{safeLimit}}
    `,
    { websiteId, startDate, endDate, safeLimit },
    'getWebsiteSessionTracesForML',
  )) as Array<{
    sessionId: string;
    createdAt: Date | string;
    urlPath: string;
    eventType: number;
    eventName?: string | null;
  }>;

  const bySession = new Map<string, MlSessionInput['events']>();
  for (const row of rows || []) {
    if (!row.sessionId) continue;
    const list = bySession.get(row.sessionId) || [];
    list.push({
      createdAt:
        row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      urlPath: row.urlPath,
      eventType: Number(row.eventType) || 1,
      eventName: row.eventName ?? null,
    });
    bySession.set(row.sessionId, list);
  }

  return Array.from(bySession.entries()).map(([sessionId, events]) => ({
    sessionId,
    events,
  }));
}

/**
 * Persists ML session anomaly results idempotently per (websiteId, sessionId).
 */
export async function upsertWebsiteSessionAnomalies(
  websiteId: string,
  predictions: MlPrediction[],
): Promise<number> {
  if (!predictions || predictions.length === 0) return 0;

  let count = 0;
  for (const pred of predictions) {
    if (!pred.session_id) continue;
    await prisma.client.sessionAnomaly.upsert({
      where: {
        websiteId_sessionId: {
          websiteId,
          sessionId: pred.session_id,
        },
      },
      create: {
        id: uuid(),
        websiteId,
        sessionId: pred.session_id,
        modelVersion: pred.model_version,
        anomalyScore: pred.anomaly_score,
        classification: pred.classification,
        observations: pred.observations,
        features: pred.features,
        analyzedAt: new Date(pred.analyzed_at),
      },
      update: {
        modelVersion: pred.model_version,
        anomalyScore: pred.anomaly_score,
        classification: pred.classification,
        observations: pred.observations,
        features: pred.features,
        analyzedAt: new Date(pred.analyzed_at),
      },
    });
    count++;
  }
  return count;
}

/**
 * Queries stored anomaly records joined with anonymous session device/browser metadata.
 */
export async function getWebsiteSessionAnomalies(
  websiteId: string,
  startDate: Date,
  endDate: Date,
  options?: { classification?: 'all' | 'normal' | 'unusual'; search?: string; limit?: number },
): Promise<{
  records: StoredSessionAnomalyRecord[];
  summary: {
    totalAnalyzed: number;
    unusualCount: number;
    normalCount: number;
    anomalyPercentage: number;
    lastAnalyzedAt: string | null;
    scoreDistribution: Array<{ bucket: string; count: number }>;
  };
}> {
  const limit = Math.min(500, Math.max(10, options?.limit ?? 200));

  const rows = (await prisma.rawQuery(
    `
    select
      sa.anomaly_id as "id",
      sa.website_id as "websiteId",
      sa.session_id as "sessionId",
      sa.model_version as "modelVersion",
      sa.anomaly_score as "anomalyScore",
      sa.classification as "classification",
      sa.observations as "observations",
      sa.features as "features",
      sa.analyzed_at as "analyzedAt",
      s.browser as "browser",
      s.device as "device",
      s.os as "os",
      s.country as "country"
    from session_anomaly sa
    left join session s
      on s.session_id = sa.session_id
     and s.website_id = sa.website_id
    where sa.website_id = {{websiteId::uuid}}
      and sa.analyzed_at between {{startDate}} and {{endDate}}
    order by sa.anomaly_score desc, sa.analyzed_at desc
    limit {{limit}}
    `,
    { websiteId, startDate, endDate, limit },
    'getWebsiteSessionAnomalies',
  )) as Array<any>;

  const allRecords: StoredSessionAnomalyRecord[] = (rows || []).map(r => ({
    id: r.id,
    websiteId: r.websiteId,
    sessionId: r.sessionId,
    modelVersion: r.modelVersion,
    anomalyScore: Number(r.anomalyScore),
    classification: r.classification,
    observations: Array.isArray(r.observations) ? r.observations : [],
    features: r.features && typeof r.features === 'object' ? r.features : null,
    analyzedAt: r.analyzedAt instanceof Date ? r.analyzedAt.toISOString() : String(r.analyzedAt),
    browser: r.browser ?? null,
    device: r.device ?? null,
    os: r.os ?? null,
    country: r.country ?? null,
  }));

  const totalAnalyzed = allRecords.length;
  const unusualCount = allRecords.filter(r => r.classification === 'unusual').length;
  const normalCount = totalAnalyzed - unusualCount;
  const anomalyPercentage =
    totalAnalyzed > 0 ? Math.round((unusualCount / totalAnalyzed) * 1000) / 10 : 0;
  const lastAnalyzedAt =
    allRecords.length > 0
      ? [...allRecords].sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))[0].analyzedAt
      : null;

  const buckets = [
    { label: '0.0–0.2', min: 0.0, max: 0.2, count: 0 },
    { label: '0.2–0.4', min: 0.2, max: 0.4, count: 0 },
    { label: '0.4–0.6', min: 0.4, max: 0.6, count: 0 },
    { label: '0.6–0.8', min: 0.6, max: 0.8, count: 0 },
    { label: '0.8–1.0', min: 0.8, max: 1.01, count: 0 },
  ];
  for (const rec of allRecords) {
    const found = buckets.find(b => rec.anomalyScore >= b.min && rec.anomalyScore < b.max);
    if (found) found.count++;
  }

  let filtered = allRecords;
  if (options?.classification && options.classification !== 'all') {
    filtered = filtered.filter(r => r.classification === options.classification);
  }
  if (options?.search?.trim()) {
    const q = options.search.trim().toLowerCase();
    filtered = filtered.filter(
      r =>
        r.sessionId.toLowerCase().includes(q) ||
        (r.browser || '').toLowerCase().includes(q) ||
        (r.device || '').toLowerCase().includes(q) ||
        r.observations.some(o => o.toLowerCase().includes(q)),
    );
  }

  return {
    records: filtered,
    summary: {
      totalAnalyzed,
      unusualCount,
      normalCount,
      anomalyPercentage,
      lastAnalyzedAt,
      scoreDistribution: buckets.map(b => ({ bucket: b.label, count: b.count })),
    },
  };
}

/**
 * Fetches stored anomaly metadata for a single session (returns null if not yet analyzed).
 */
export async function getSessionAnomalyById(
  websiteId: string,
  sessionId: string,
): Promise<StoredSessionAnomalyRecord | null> {
  const row = await prisma.client.sessionAnomaly.findUnique({
    where: {
      websiteId_sessionId: { websiteId, sessionId },
    },
  });

  if (!row) return null;

  return {
    id: row.id,
    websiteId: row.websiteId,
    sessionId: row.sessionId,
    modelVersion: row.modelVersion,
    anomalyScore: row.anomalyScore,
    classification: row.classification,
    observations: Array.isArray(row.observations) ? (row.observations as string[]) : [],
    features:
      row.features && typeof row.features === 'object'
        ? (row.features as Record<string, number>)
        : null,
    analyzedAt: row.analyzedAt.toISOString(),
  };
}
