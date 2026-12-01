import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import type { RawNavigationEvent } from '@/lib/master-graph-engine';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getNavigationGraph';
const DEFAULT_EVENT_LIMIT = 5000;
const MAX_EVENT_LIMIT = 10000;

export interface NavigationGraphQueryParameters {
  startDate: Date;
  endDate: Date;
  limit?: number;
}

export async function getNavigationGraphEvents(
  ...args: [websiteId: string, parameters: NavigationGraphQueryParameters, filters: QueryFilters]
): Promise<RawNavigationEvent[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: NavigationGraphQueryParameters,
  filters: QueryFilters,
): Promise<RawNavigationEvent[]> {
  const { startDate, endDate } = parameters;
  const eventLimit = Math.min(
    MAX_EVENT_LIMIT,
    Math.max(100, Number(parameters.limit) || DEFAULT_EVENT_LIMIT),
  );
  const { rawQuery, parseFilters } = prisma;
  const { filterQuery, joinSessionQuery, cohortQuery, queryParams } = parseFilters(
    {
      ...filters,
      websiteId,
      startDate,
      endDate,
    },
    { joinSession: true },
  );

  const rows = await rawQuery(
    `
    select
      website_event.session_id as "sessionId",
      website_event.visit_id as "visitId",
      website_event.created_at as "createdAt",
      website_event.url_path as "urlPath",
      website_event.url_query as "urlQuery",
      website_event.event_type as "eventType",
      website_event.event_name as "eventName",
      website_event.hostname as "hostname",
      session.device as "device",
      session.browser as "browser",
      session.os as "os",
      session.country as "country",
      sa.classification as "anomalyClassification"
    from website_event
    ${cohortQuery}
    ${joinSessionQuery}
    left join session_anomaly sa
      on sa.website_id = website_event.website_id
     and sa.session_id = website_event.session_id
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type != ${EVENT_TYPE.performance}
      ${filterQuery}
    order by website_event.created_at desc
    limit {{eventLimit}}
    `,
    {
      ...queryParams,
      eventLimit,
    },
    FUNCTION_NAME,
  );

  return Array.isArray(rows) ? (rows as RawNavigationEvent[]) : [];
}

async function clickhouseQuery(
  websiteId: string,
  parameters: NavigationGraphQueryParameters,
  filters: QueryFilters,
): Promise<RawNavigationEvent[]> {
  const { startDate, endDate } = parameters;
  const eventLimit = Math.min(
    MAX_EVENT_LIMIT,
    Math.max(100, Number(parameters.limit) || DEFAULT_EVENT_LIMIT),
  );
  const { rawQuery, parseFilters } = clickhouse;
  const { filterQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
  });

  const rows = await rawQuery(
    `
    select
      session_id as sessionId,
      visit_id as visitId,
      created_at as createdAt,
      url_path as urlPath,
      url_query as urlQuery,
      event_type as eventType,
      event_name as eventName,
      hostname,
      device,
      browser,
      os,
      country
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type != ${EVENT_TYPE.performance}
      ${filterQuery}
    order by created_at desc
    limit {eventLimit:UInt32}
    `,
    {
      ...queryParams,
      eventLimit,
    },
    FUNCTION_NAME,
  );

  return Array.isArray(rows) ? (rows as RawNavigationEvent[]) : [];
}
