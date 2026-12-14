'use client';
import { Column, Loading } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { TypeIcon } from '@/components/common/TypeIcon';
import {
  useApi,
  useDateRange,
  useFormat,
  useNavigation,
  useSessionActivityQuery,
  useSessionAnomalyQuery,
  useWebsiteSessionsQuery,
} from '@/components/hooks';
import { ExternalLink, Eye, RefreshCw, Route, Search, Zap } from '@/components/icons';
import { JourneyGraphView } from '@/components/journey/JourneyGraphView';
import { SessionAnomalyBanner } from '@/components/journey/SessionAnomalyBanner';
import styles from './UserJourneyPage.module.css';

export function UserJourneyPage({ websiteId }: { websiteId: string }) {
  const { query, router, updateParams } = useNavigation();
  const { formatValue } = useFormat();
  const { dateRange } = useDateRange();

  const selectedSessionId = (query?.session as string) || '';
  const [searchTerm, setSearchTerm] = useState('');

  // Fetch website sessions
  const sessionsQuery = useWebsiteSessionsQuery(websiteId);
  const rawSessions = (sessionsQuery?.data?.data as any[]) || [];

  // Filter sessions by search term
  const filteredSessions = useMemo(() => {
    if (!searchTerm.trim()) return rawSessions;
    const term = searchTerm.toLowerCase();
    return rawSessions.filter((s: any) => {
      const idMatch = s.id?.toLowerCase().includes(term);
      const browserMatch = s.browser?.toLowerCase().includes(term);
      const osMatch = s.os?.toLowerCase().includes(term);
      const countryMatch = s.country?.toLowerCase().includes(term);
      const cityMatch = s.city?.toLowerCase().includes(term);
      const deviceMatch = s.device?.toLowerCase().includes(term);
      return idMatch || browserMatch || osMatch || countryMatch || cityMatch || deviceMatch;
    });
  }, [rawSessions, searchTerm]);

  // If no session selected yet but we have sessions, pick the first one automatically
  const activeSessionId =
    selectedSessionId || (filteredSessions.length > 0 ? filteredSessions[0].id : '');

  // Select session handler
  const handleSelectSession = (id: string) => {
    router.push(updateParams({ session: id }), { scroll: false });
  };

  // Fetch session activity for the active session
  const activityQuery = useSessionActivityQuery(
    websiteId,
    activeSessionId,
    dateRange.startDate,
    dateRange.endDate,
  );
  const anomalyQuery = useSessionAnomalyQuery(websiteId, activeSessionId);
  const sessionAnomaly = anomalyQuery?.data?.anomaly ?? null;

  const activities = (activityQuery?.data as any[]) || [];
  const { get, useQuery } = useApi();

  const lastActivity = activities.length > 0 ? activities[activities.length - 1] : null;
  const lastNodeKey = lastActivity
    ? lastActivity.eventName
      ? `event:${lastActivity.eventName}`
      : `page:${lastActivity.urlPath || '/'}`
    : '';
  const prevActivity = activities.length > 1 ? activities[activities.length - 2] : null;
  const prevNodeKey = prevActivity
    ? prevActivity.eventName
      ? `event:${prevActivity.eventName}`
      : `page:${prevActivity.urlPath || '/'}`
    : undefined;

  const navPredictionQuery = useQuery<any>({
    queryKey: ['session:nav-predict', { websiteId, lastNodeKey, prevNodeKey }],
    queryFn: () =>
      get(`/websites/${websiteId}/ml/navigation`, {
        startAt: +dateRange.startDate,
        endAt: +dateRange.endDate,
        currentNode: lastNodeKey,
        ...(prevNodeKey ? { prevNode: prevNodeKey } : {}),
        topK: 3,
      }),
    enabled: Boolean(websiteId && lastNodeKey),
    retry: false,
  });
  const predictedNext = navPredictionQuery?.data?.predictions || [];

  return (
    <Column gap="3" className={styles.container}>
      {/* Umami Standard Website Controls (Date filters, compare, export) */}
      <WebsiteControls websiteId={websiteId} />

      <div className={styles.layout}>
        {/* Left Pane: Session Explorer */}
        <div className={styles.sidebar} data-test="session-explorer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--zen-fg)' }}>
              Recorded Sessions ({filteredSessions.length})
            </span>
            {sessionsQuery.isLoading && <Loading size="sm" />}
          </div>

          {/* Search Bar */}
          <div className={styles.searchBar}>
            <Search size={14} color="var(--zen-fg-muted)" />
            <input
              type="text"
              placeholder="Search by ID, browser, country..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className={styles.searchInput}
              aria-label="Search sessions"
            />
          </div>

          {/* Sessions List */}
          <div className={styles.sessionList}>
            {filteredSessions.length === 0 && !sessionsQuery.isLoading && (
              <div
                style={{
                  textAlign: 'center',
                  color: 'var(--zen-fg-muted)',
                  fontSize: '12px',
                  marginTop: '30px',
                }}
              >
                No sessions found for selected date range.
              </div>
            )}

            {filteredSessions.map((session: any) => {
              const isSelected = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`${styles.sessionItem} ${isSelected ? styles.sessionItemSelected : ''}`}
                  onClick={() => handleSelectSession(session.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => e.key === 'Enter' && handleSelectSession(session.id)}
                  data-test={`session-item-${session.id}`}
                >
                  <div className={styles.sessionItemHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Avatar seed={session.id} size={24} />
                      <span className={styles.sessionId} title={session.id}>
                        {session.id.slice(0, 8)}...
                      </span>
                    </div>
                    {session.createdAt && (
                      <span style={{ fontSize: '11px', color: 'var(--zen-fg-muted)' }}>
                        <DateDistance date={new Date(session.createdAt)} />
                      </span>
                    )}
                  </div>

                  <div className={styles.sessionMeta}>
                    <span className={styles.badge}>
                      <Eye size={10} color="#38bdf8" /> {session.views || 0}
                    </span>
                    <span className={styles.badge}>
                      <Zap size={10} color="#a855f7" /> {session.events || 0}
                    </span>
                    {session.browser && (
                      <span className={styles.badge}>
                        <TypeIcon type="browser" value={session.browser}>
                          {formatValue(session.browser, 'browser')}
                        </TypeIcon>
                      </span>
                    )}
                    {session.country && (
                      <span className={styles.badge}>
                        <TypeIcon type="country" value={session.country}>
                          {session.city ? `${session.city}, ` : ''}
                          {formatValue(session.country, 'country')}
                        </TypeIcon>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Interactive Journey Graph View */}
        <div className={styles.mainPanel}>
          {activeSessionId ? (
            <>
              {/* Active Session Header */}
              <div className={styles.activeSessionHeader}>
                <div className={styles.activeSessionTitle}>
                  <Avatar seed={activeSessionId} size={28} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Session</span>
                      <span style={{ fontFamily: 'monospace', fontSize: '13px', color: '#38bdf8' }}>
                        {activeSessionId}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.headerActions}>
                  <button
                    type="button"
                    onClick={() => activityQuery.refetch()}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--zen-border)',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '12px',
                      color: 'var(--zen-fg)',
                    }}
                    title="Refresh session activity"
                    aria-label="Refresh session activity"
                  >
                    <RefreshCw
                      size={12}
                      className={activityQuery.isFetching ? 'animate-spin' : ''}
                    />
                    <span>Refresh</span>
                  </button>

                  <Link
                    href={`/websites/${websiteId}/sessions/${activeSessionId}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '12px',
                      color: 'var(--zen-fg-muted)',
                      textDecoration: 'none',
                      padding: '4px 8px',
                      border: '1px solid var(--zen-border)',
                      borderRadius: '4px',
                    }}
                  >
                    <span>Full Profile</span>
                    <ExternalLink size={12} />
                  </Link>
                </div>
              </div>

              {/* ML Session Anomaly Summary (when analyzed) */}
              <SessionAnomalyBanner anomaly={sessionAnomaly} websiteId={websiteId} />

              {/* Activity Loading / Graph */}
              {activityQuery.isLoading ? (
                <div
                  style={{
                    height: '560px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--zen-surface)',
                    borderRadius: '8px',
                    border: '1px solid var(--zen-border)',
                  }}
                >
                  <Loading />
                </div>
              ) : (
                <JourneyGraphView
                  sessionActivity={activities}
                  anomaly={sessionAnomaly}
                  predictedNext={predictedNext}
                  showStats={true}
                  showPlayback={true}
                  highlightRapidTransitions={sessionAnomaly?.classification === 'unusual'}
                />
              )}
            </>
          ) : (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>
                <Route size={24} />
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--zen-fg)' }}>
                No Session Selected
              </h3>
              <p style={{ maxWidth: '360px', fontSize: '13px' }}>
                Select a recorded session from the explorer list on the left to reconstruct its
                chronological user journey, observed dwell times, and loop transitions.
              </p>
            </div>
          )}
        </div>
      </div>
    </Column>
  );
}
