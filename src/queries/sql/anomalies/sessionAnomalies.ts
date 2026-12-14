import { EVENT_TYPE } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import type {
  MlHistoricalComparison,
  MlPatternSummary,
  MlPrediction,
  MlSessionInput,
} from '@/lib/ml-bridge';
import prisma from '@/lib/prisma';

const DEFAULT_ML_EVENT_LIMIT = 8000;

export interface SessionAnomalyDetails {
  historicalComparison?: MlHistoricalComparison[];
  anomalousPatterns?: MlPatternSummary[];
  diagnostics?: Record<string, unknown>;
}

export interface StoredSessionAnomalyRecord {
  id: string;
  websiteId: string;
  sessionId: string;
  modelVersion: string;
  anomalyScore: number;
  classification: string;
  observations: string[];
  features: Record<string, number> | null;
  details?: SessionAnomalyDetails | null;
  analyzedAt: string;
  browser?: string | null;
  device?: string | null;
  os?: string | null;
  country?: string | null;
}

function parseJsonValue<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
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
    const details: SessionAnomalyDetails = {
      historicalComparison: pred.historical_comparison || [],
      anomalousPatterns: pred.anomalous_patterns || [],
      diagnostics: pred.diagnostics || {},
    };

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
        observations: pred.observations as any,
        features: pred.features as any,
        details: details as any,
        analyzedAt: new Date(pred.analyzed_at),
      },
      update: {
        modelVersion: pred.model_version,
        anomalyScore: pred.anomaly_score,
        classification: pred.classification,
        observations: pred.observations as any,
        features: pred.features as any,
        details: details as any,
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
    patternBreakdown: Array<{ type: string; label: string; count: number }>;
    timeline: Array<{ date: string; total: number; unusual: number; rate: number }>;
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
      sa.details as "details",
      sa.analyzed_at as "analyzedAt",
      s.browser as "browser",
      s.device as "device",
      s.os as "os",
      s.country as "country",
      s.created_at as "sessionCreatedAt"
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

  const allRecords: Array<StoredSessionAnomalyRecord & { sessionCreatedAt?: string }> = (
    rows || []
  ).map(r => {
    const parsedObs = parseJsonValue<unknown>(r.observations, []);
    const parsedFeatures = parseJsonValue<Record<string, number> | null>(r.features, null);
    const parsedDetails = parseJsonValue<SessionAnomalyDetails | null>(r.details, null);
    return {
      id: r.id,
      websiteId: r.websiteId,
      sessionId: r.sessionId,
      modelVersion: r.modelVersion,
      anomalyScore: Number(r.anomalyScore),
      classification: r.classification,
      observations: Array.isArray(parsedObs) ? (parsedObs as string[]) : [],
      features: parsedFeatures && typeof parsedFeatures === 'object' ? parsedFeatures : null,
      details: parsedDetails && typeof parsedDetails === 'object' ? parsedDetails : null,
      analyzedAt: r.analyzedAt instanceof Date ? r.analyzedAt.toISOString() : String(r.analyzedAt),
      browser: r.browser ?? null,
      device: r.device ?? null,
      os: r.os ?? null,
      country: r.country ?? null,
      sessionCreatedAt: r.sessionCreatedAt
        ? r.sessionCreatedAt instanceof Date
          ? r.sessionCreatedAt.toISOString()
          : String(r.sessionCreatedAt)
        : undefined,
    };
  });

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
  const patternMap = new Map<string, { type: string; label: string; count: number }>();
  const dayMap = new Map<string, { total: number; unusual: number }>();

  for (const rec of allRecords) {
    const found = buckets.find(b => rec.anomalyScore >= b.min && rec.anomalyScore < b.max);
    if (found) found.count++;

    if (rec.classification === 'unusual') {
      for (const pat of rec.details?.anomalousPatterns || []) {
        const cur = patternMap.get(pat.type) || { type: pat.type, label: pat.label, count: 0 };
        cur.count += 1;
        patternMap.set(pat.type, cur);
      }
    }

    const dayKey = (rec.sessionCreatedAt || rec.analyzedAt).slice(0, 10);
    if (dayKey) {
      const entry = dayMap.get(dayKey) || { total: 0, unusual: 0 };
      entry.total += 1;
      if (rec.classification === 'unusual') entry.unusual += 1;
      dayMap.set(dayKey, entry);
    }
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

  const timeline = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, counts]) => ({
      date,
      total: counts.total,
      unusual: counts.unusual,
      rate: counts.total > 0 ? Math.round((counts.unusual / counts.total) * 1000) / 10 : 0,
    }));

  return {
    records: filtered.map(({ sessionCreatedAt: _ignored, ...rest }) => rest),
    summary: {
      totalAnalyzed,
      unusualCount,
      normalCount,
      anomalyPercentage,
      lastAnalyzedAt,
      scoreDistribution: buckets.map(b => ({ bucket: b.label, count: b.count })),
      patternBreakdown: Array.from(patternMap.values()).sort((a, b) => b.count - a.count),
      timeline,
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

  const parsedObs = parseJsonValue<unknown>(row.observations, []);
  const parsedFeatures = parseJsonValue<Record<string, number> | null>(row.features, null);
  const parsedDetails = parseJsonValue<SessionAnomalyDetails | null>(row.details, null);

  return {
    id: row.id,
    websiteId: row.websiteId,
    sessionId: row.sessionId,
    modelVersion: row.modelVersion,
    anomalyScore: row.anomalyScore,
    classification: row.classification,
    observations: Array.isArray(parsedObs) ? (parsedObs as string[]) : [],
    features: parsedFeatures && typeof parsedFeatures === 'object' ? parsedFeatures : null,
    details: parsedDetails && typeof parsedDetails === 'object' ? parsedDetails : null,
    analyzedAt: row.analyzedAt.toISOString(),
  };
}
