import crypto from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, notFound, unauthorized } from '@/lib/response';
import { normalizeStudioWidgets, studioLayoutPayloadSchema } from '@/lib/studio/layout-schema';
import type { StudioDashboardLayout } from '@/lib/studio/types';
import { canViewWebsite } from '@/permissions';

const STUDIO_BOARD_TYPE = 'studio';

function mapBoardToStudioLayout(board: any): StudioDashboardLayout {
  const params = (board.parameters || {}) as Record<string, any>;
  return {
    id: board.id,
    name: board.name || 'Untitled Studio',
    description: board.description || '',
    templateId: typeof params.templateId === 'string' ? params.templateId : 'executive-overview',
    websiteId: typeof params.websiteId === 'string' ? params.websiteId : undefined,
    updatedAt: (board.updatedAt || board.createdAt || new Date()).toISOString(),
    widgets: Array.isArray(params.widgets) ? params.widgets : [],
  };
}

export async function GET(request: Request) {
  const querySchema = z.object({
    websiteId: z.string().optional(),
  });
  const { auth, query, error } = await parseRequest(request, querySchema);
  if (error) return error();

  const boards = await prisma.client.board.findMany({
    where: {
      userId: auth.user.id,
      type: STUDIO_BOARD_TYPE,
    },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });

  const layouts = boards
    .map(mapBoardToStudioLayout)
    .filter(l => !query?.websiteId || !l.websiteId || l.websiteId === query.websiteId);

  return json({ layouts });
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, studioLayoutPayloadSchema);
  if (error) return error();

  if (body.websiteId) {
    const allowed = await canViewWebsite(auth, body.websiteId);
    if (!allowed) {
      return unauthorized();
    }
  }

  const normalizedWidgets = normalizeStudioWidgets(body.widgets);
  const parameters = {
    templateId: body.templateId,
    websiteId: body.websiteId || null,
    widgets: normalizedWidgets,
  };

  if (body.id) {
    const existing = await prisma.client.board.findUnique({ where: { id: body.id } });
    if (existing) {
      if (existing.userId !== auth.user.id || existing.type !== STUDIO_BOARD_TYPE) {
        return unauthorized();
      }
      const updated = await prisma.client.board.update({
        where: { id: body.id },
        data: {
          name: body.name,
          description: body.description,
          parameters: parameters as any,
          updatedAt: new Date(),
        },
      });
      return json({ layout: mapBoardToStudioLayout(updated) });
    }
  }

  const created = await prisma.client.board.create({
    data: {
      id: body.id || crypto.randomUUID(),
      type: STUDIO_BOARD_TYPE,
      name: body.name,
      description: body.description,
      parameters: parameters as any,
      userId: auth.user.id,
    },
  });

  return json({ layout: mapBoardToStudioLayout(created) });
}

export async function DELETE(request: Request) {
  const querySchema = z.object({
    id: z.string().min(1),
  });
  const { auth, query, error } = await parseRequest(request, querySchema);
  if (error) return error();
  if (!query?.id) return badRequest({ message: 'Layout id is required.' });

  const existing = await prisma.client.board.findUnique({ where: { id: query.id } });
  if (!existing || existing.type !== STUDIO_BOARD_TYPE) {
    return notFound();
  }
  if (existing.userId !== auth.user.id) {
    return unauthorized();
  }

  await prisma.client.board.delete({ where: { id: query.id } });
  return json({ deleted: true });
}
