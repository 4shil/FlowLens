'use client';

import Link from '@/components/common/Link';
import { useRealtimeQuery, useWebsiteSessionsQuery } from '@/components/hooks';
import type { WidgetInstance } from '@/lib/studio/types';
import { getWidgetDefinition } from '@/lib/studio/widget-registry';
import styles from '../Studio.module.css';
import { WidgetCard, type WidgetCardProps } from '../WidgetCard';

export function SessionsAndFeedWidget({
  websiteId,
  widget,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const def = getWidgetDefinition(widget.type);
  const limit = widget.config?.limit || 6;

  if (widget.type === 'live_activity_feed') {
    return (
      <LiveActivityInner
        websiteId={websiteId}
        widget={widget}
        def={def}
        limit={limit}
        cardProps={cardProps}
      />
    );
  }

  return (
    <RecentSessionsInner
      websiteId={websiteId}
      widget={widget}
      def={def}
      limit={limit}
      cardProps={cardProps}
    />
  );
}

function RecentSessionsInner({
  websiteId,
  widget,
  def,
  limit,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  limit: number;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const { data, isLoading, error } = useWebsiteSessionsQuery(websiteId, { pageSize: limit });
  const sessions = (data?.data || []).slice(0, limit);

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && sessions.length === 0}
      {...cardProps}
    >
      <table className={styles.listTable}>
        <thead>
          <tr>
            <th>Session</th>
            <th>Browser / OS</th>
            <th>Views</th>
            <th>Visits</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s: any) => (
            <tr key={s.id}>
              <td>
                <Link href={`/websites/${websiteId}/user-journey?session=${s.id}`}>
                  {String(s.id).slice(0, 8)}
                </Link>
              </td>
              <td>
                {s.browser || 'Unknown'} / {s.os || 'Unknown'}
              </td>
              <td>{s.views ?? 0}</td>
              <td>{s.visits ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </WidgetCard>
  );
}

function LiveActivityInner({
  websiteId,
  widget,
  def,
  limit,
  cardProps,
}: {
  websiteId: string;
  widget: WidgetInstance;
  def: ReturnType<typeof getWidgetDefinition>;
  limit: number;
  cardProps?: Partial<WidgetCardProps>;
}) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);
  const events = (data?.events || []).slice(0, limit);
  const activeCount = data?.totals?.visitors ?? 0;

  return (
    <WidgetCard
      id={widget.id}
      title={widget.title}
      subtitle={widget.subtitle}
      colSpan={widget.colSpan}
      rowSpan={widget.rowSpan}
      minColSpan={def.minColSpan}
      maxColSpan={def.maxColSpan}
      isLoading={isLoading}
      error={error}
      isEmpty={!isLoading && !error && events.length === 0 && activeCount === 0}
      emptyMessage="No active realtime events in the last 30 minutes."
      headerRight={
        <span style={{ fontSize: 12, fontWeight: 600, color: '#16a34a' }}>
          {activeCount} active
        </span>
      }
      {...cardProps}
    >
      <table className={styles.listTable}>
        <thead>
          <tr>
            <th>Path</th>
            <th>Event</th>
          </tr>
        </thead>
        <tbody>
          {events.map((ev: any, idx: number) => (
            <tr key={`${ev.sessionId || idx}-${ev.createdAt || idx}`}>
              <td>{ev.urlPath || '/'}</td>
              <td>{ev.eventName || 'pageview'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </WidgetCard>
  );
}
