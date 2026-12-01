import type { StoredSessionAnomalyRecord } from '@/queries/sql/anomalies/sessionAnomalies';
import { useApi } from '../useApi';

export function useSessionAnomalyQuery(websiteId: string, sessionId: string) {
  const { get, useQuery } = useApi();

  return useQuery<{ anomaly: StoredSessionAnomalyRecord | null }>({
    queryKey: ['session:anomaly', { websiteId, sessionId }],
    queryFn: () => get(`/websites/${websiteId}/sessions/${sessionId}/anomaly`),
    enabled: Boolean(websiteId && sessionId),
  });
}
