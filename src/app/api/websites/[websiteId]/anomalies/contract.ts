import { z } from 'zod';
import { anomaliesActionSchema, anomaliesQuerySchema } from '@/lib/analytics-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, notFoundResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/anomalies',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteAnomalies',
      summary: 'Get website session anomaly scores and ML model status',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }), query: anomaliesQuerySchema },
      responses: {
        '200': {
          description: 'Session anomaly records, summary metrics, and model status.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  records: { type: 'array', items: { type: 'object' } },
                  summary: { type: 'object' },
                  modelStatus: { type: 'object' },
                },
                required: ['records', 'summary', 'modelStatus'],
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
  defineOperation({
    method: 'post',
    path: '/api/websites/{websiteId}/anomalies',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'runWebsiteAnomalyAction',
      summary: 'Train, retrain, analyze, or evaluate session anomaly model',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }) },
      requestBody: {
        content: {
          'application/json': {
            schema: anomaliesActionSchema,
          },
        },
      },
      responses: {
        '200': {
          description: 'Action result.',
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
      },
    },
  }),
] as const;
