import type { AnalyticsParameters } from '@/lib/analytics-query';
import type { MlModelMetadata } from '@/lib/ml-bridge';
import type { MlJobRecord } from '@/lib/ml-jobs';
import type { ReactQueryOptions } from '@/lib/types';
import type { StoredSessionAnomalyRecord } from '@/queries/sql/anomalies/sessionAnomalies';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface WebsiteAnomaliesResponse {
  records: StoredSessionAnomalyRecord[];
  summary: {
    totalAnalyzed: number;
    unusualCount: number;
    normalCount: number;
    anomalyPercentage: number;
    lastAnalyzedAt: string | null;
    scoreDistribution: Array<{ bucket: string; count: number }>;
    patternBreakdown?: Array<{ type: string; label: string; count: number }>;
    timeline?: Array<{ date: string; total: number; unusual: number; rate: number }>;
  };
  modelStatus: MlModelMetadata;
  jobs?: MlJobRecord[];
}

export interface AnomaliesQueryParams extends AnalyticsParameters {
  classification?: 'all' | 'normal' | 'unusual';
  search?: string;
}

export function useAnomaliesQuery(
  params: AnomaliesQueryParams,
  options?: ReactQueryOptions<WebsiteAnomaliesResponse>,
) {
  return useAnalyticsQuery<WebsiteAnomaliesResponse>('anomalies', params, options);
}
