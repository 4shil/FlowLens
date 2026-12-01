import { z } from 'zod';
import { studioLayoutPayloadSchema } from '@/lib/studio/layout-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, notFoundResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/studio/layouts',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getStudioLayouts',
      summary: 'List saved FlowLens Studio dashboard layouts for the current user',
      tags: ['Boards'],
      requestParams: {
        query: z.object({ websiteId: z.string().optional() }),
      },
      responses: {
        '200': {
          description: 'List of saved FlowLens Studio dashboard layouts.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  layouts: { type: 'array', items: { type: 'object' } },
                },
                required: ['layouts'],
              },
            },
          },
        },
        '401': unauthorizedResponse,
      },
    },
  }),
  defineOperation({
    method: 'post',
    path: '/api/studio/layouts',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'saveStudioLayout',
      summary: 'Create or update a FlowLens Studio dashboard layout',
      tags: ['Boards'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: studioLayoutPayloadSchema,
          },
        },
      },
      responses: {
        '200': {
          description: 'Saved Studio dashboard layout.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  layout: { type: 'object' },
                },
                required: ['layout'],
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
    method: 'delete',
    path: '/api/studio/layouts',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'deleteStudioLayout',
      summary: 'Delete a saved FlowLens Studio dashboard layout',
      tags: ['Boards'],
      requestParams: {
        query: z.object({ id: z.string().min(1) }),
      },
      responses: {
        '200': {
          description: 'Deletion confirmation.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { deleted: { type: 'boolean' } },
                required: ['deleted'],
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
];
