import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/sessions/{sessionId}/anomaly',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteSessionAnomaly',
      summary: 'Get stored ML anomaly result for a single session',
      tags: ['Sessions'],
      requestParams: {
        path: z.object({ websiteId: z.uuid(), sessionId: z.uuid() }),
      },
      responses: {
        '200': {
          description: 'Session anomaly result or null if not analyzed.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  anomaly: { type: ['object', 'null'] },
                },
                required: ['anomaly'],
              },
            },
          },
        },
        '401': unauthorizedResponse,
      },
    },
  }),
] as const;
