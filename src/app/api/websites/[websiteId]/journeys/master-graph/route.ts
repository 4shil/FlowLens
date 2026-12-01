import { masterGraphQuerySchema } from '@/lib/analytics-schema';
import { buildMasterNavigationGraph } from '@/lib/master-graph-engine';
import { generateMasterGraphInsights } from '@/lib/master-graph-insights';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getNavigationGraphEvents } from '@/queries/sql/journeys/getNavigationGraph';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, masterGraphQuerySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'journeys'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);
  const rawEvents = await getNavigationGraphEvents(
    websiteId,
    {
      startDate: filters.startDate,
      endDate: filters.endDate,
      limit: query.limit,
    },
    filters,
  );

  const graph = buildMasterNavigationGraph(rawEvents, {
    eventMode: query.eventMode,
    sessionClassification: query.sessionClassification,
    device: query.deviceFilter,
    browser: query.browserFilter,
    entryPage: query.entryPage,
    exitPage: query.exitPage,
    minTransitionFrequency: query.minTransitionFrequency,
    maxNodes: query.maxNodes,
    simplifiedMode: query.simplifiedMode === 'true',
  });

  const insights = generateMasterGraphInsights(graph);

  return json({
    graph,
    insights,
    generatedAt: new Date().toISOString(),
  });
}
