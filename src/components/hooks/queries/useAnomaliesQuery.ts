import type { AnalyticsParameters } from '@/lib/analytics-query';
import type { MlModelMetadata } from '@/lib/ml-bridge';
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
  };
  modelStatus: MlModelMetadata;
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
