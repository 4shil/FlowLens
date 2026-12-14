import { z } from 'zod';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = z.object({
    conversationId: z.string().optional(),
  });
  const { auth, query, error } = await parseRequest(request, schema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const conversations = await prisma.client.aiConversation.findMany({
    where: { websiteId, userId: auth.user.id },
    orderBy: { updatedAt: 'desc' },
    take: 30,
  });

  const activeId = query.conversationId || conversations[0]?.id;
  const messages = activeId
    ? await prisma.client.aiMessage.findMany({
        where: { conversationId: activeId },
        orderBy: { createdAt: 'asc' },
        take: 100,
      })
    : [];

  return json({
    conversations,
    activeConversationId: activeId || null,
    messages,
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = z.object({
    conversationId: z.string().min(1),
  });
  const { auth, query, error } = await parseRequest(request, schema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const existing = await prisma.client.aiConversation.findUnique({
    where: { id: query.conversationId },
  });
  if (!existing) return badRequest({ message: 'Conversation not found.' });
  if (existing.websiteId !== websiteId || existing.userId !== auth.user.id) {
    return unauthorized();
  }

  await prisma.client.$transaction([
    prisma.client.aiMessage.deleteMany({ where: { conversationId: existing.id } }),
    prisma.client.aiConversation.delete({ where: { id: existing.id } }),
  ]);

  return json({ ok: true });
}
