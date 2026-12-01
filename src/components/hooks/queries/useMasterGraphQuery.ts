import { keepPreviousData } from '@tanstack/react-query';
import type { AnalyticsParameters } from '@/lib/analytics-query';
import type { MasterGraphResult } from '@/lib/master-graph-engine';
import type { BehavioralInsight } from '@/lib/master-graph-insights';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface MasterGraphApiResponse {
  graph: MasterGraphResult;
  insights: BehavioralInsight[];
  generatedAt: string;
}

export interface MasterGraphQueryParams extends AnalyticsParameters {
  eventMode?: 'all' | 'pageviews' | 'events';
  sessionClassification?: 'all' | 'normal' | 'unusual';
  deviceFilter?: string;
  browserFilter?: string;
  entryPage?: string;
  exitPage?: string;
  minTransitionFrequency?: number;
  maxNodes?: number;
  simplifiedMode?: 'true' | 'false';
  limit?: number;
}

export function useMasterGraphQuery(
  params: MasterGraphQueryParams,
  options?: ReactQueryOptions<MasterGraphApiResponse>,
) {
  return useAnalyticsQuery<MasterGraphApiResponse>('journeys/master-graph', params, {
    placeholderData: keepPreviousData,
    ...options,
  });
}
