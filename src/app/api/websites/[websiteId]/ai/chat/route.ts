import crypto from 'node:crypto';
import { z } from 'zod';
import { type ChatStreamEvent, runChatOrchestrator } from '@/lib/ai/orchestrator';
import prisma from '@/lib/prisma';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';

const chatBodySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  conversationId: z.string().max(100).optional(),
  sessionId: z.string().max(120).optional(),
  startAt: z.coerce.number().int().optional(),
  endAt: z.coerce.number().int().optional(),
  stream: z.boolean().optional().default(true),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, body, error } = await parseRequest(request, chatBodySchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(
    { startAt: body.startAt, endAt: body.endAt },
    websiteId,
  );

  let conversationId = body.conversationId;
  let title = body.message.slice(0, 72);

  if (conversationId) {
    const existing = await prisma.client.aiConversation.findUnique({
      where: { id: conversationId },
    });
    if (!existing || existing.websiteId !== websiteId || existing.userId !== auth.user.id) {
      conversationId = undefined;
    } else {
      title = existing.title;
    }
  }

  if (!conversationId) {
    conversationId = crypto.randomUUID();
    await prisma.client.aiConversation.create({
      data: {
        id: conversationId,
        websiteId,
        userId: auth.user.id,
        title,
      },
    });
  }

  const priorRows = await prisma.client.aiMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'asc' },
    take: 16,
  });

  await prisma.client.aiMessage.create({
    data: {
      id: crypto.randomUUID(),
      conversationId,
      role: 'user',
      content: body.message,
    },
  });

  const history = priorRows.map(r => ({
    role: (r.role === 'assistant' ? 'assistant' : 'user') as 'assistant' | 'user',
    content: r.content,
  }));

  if (!body.stream) {
    const output = await runChatOrchestrator({
      question: body.message,
      history,
      toolContext: {
        auth,
        websiteId,
        startDate: filters.startDate,
        endDate: filters.endDate,
        sessionId: body.sessionId,
      },
      signal: request.signal,
    });
    const assistantMsgId = crypto.randomUUID();
    await prisma.client.aiMessage.create({
      data: {
        id: assistantMsgId,
        conversationId,
        role: 'assistant',
        content: output.content,
        toolCalls: output.toolCalls as any,
        visualizations: output.visualizations as any,
        citations: output.citations as any,
        tokenUsage: { ...output.usage, mode: output.mode, model: output.model, estimatedCostUsd: output.estimatedCostUsd } as any,
      },
    });
    await prisma.client.aiConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    return json({ conversationId, messageId: assistantMsgId, ...output });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (ev: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
      };

      try {
        sendEvent({ type: 'conversation', conversationId: conversationId!, title });

        const output = await runChatOrchestrator({
          question: body.message,
          history,
          toolContext: {
            auth,
            websiteId,
            startDate: filters.startDate,
            endDate: filters.endDate,
            sessionId: body.sessionId,
          },
          signal: request.signal,
          emit: sendEvent,
        });

        const assistantMsgId = crypto.randomUUID();
        await prisma.client.aiMessage.create({
          data: {
            id: assistantMsgId,
            conversationId: conversationId!,
            role: 'assistant',
            content: output.content,
            toolCalls: output.toolCalls as any,
            visualizations: output.visualizations as any,
            citations: output.citations as any,
            tokenUsage: {
              ...output.usage,
              mode: output.mode,
              model: output.model,
              estimatedCostUsd: output.estimatedCostUsd,
            } as any,
          },
        });
        await prisma.client.aiConversation.update({
          where: { id: conversationId! },
          data: { updatedAt: new Date() },
        });

        sendEvent({ type: 'done', messageId: assistantMsgId });
      } catch (err) {
        sendEvent({
          type: 'error',
          message: err instanceof Error ? err.message : 'Streaming interrupted',
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
