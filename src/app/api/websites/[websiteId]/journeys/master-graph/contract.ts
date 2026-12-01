import { z } from 'zod';
import { masterGraphQuerySchema } from '@/lib/analytics-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, notFoundResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/journeys/master-graph',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteMasterGraph',
      summary: 'Get aggregated website master navigation graph',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }), query: masterGraphQuerySchema },
      responses: {
        '200': {
          description: 'Aggregated navigation graph and behavioral insights.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  graph: { type: 'object' },
                  insights: { type: 'array', items: { type: 'object' } },
                  generatedAt: { type: 'string' },
                },
                required: ['graph', 'insights', 'generatedAt'],
              },
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '404': notFoundResponse,
      },
    },
  }),
] as const;
