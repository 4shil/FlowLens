import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, POST } from './route';

const mockParseRequest = vi.fn();
const mockCanViewWebsite = vi.fn();
const mockFindMany = vi.fn();
const mockFindUnique = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();

vi.mock('@/lib/request', () => ({
  parseRequest: (...args: unknown[]) => mockParseRequest(...args),
}));

vi.mock('@/permissions', () => ({
  canViewWebsite: (...args: unknown[]) => mockCanViewWebsite(...args),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      board: {
        findMany: (...args: unknown[]) => mockFindMany(...args),
        findUnique: (...args: unknown[]) => mockFindUnique(...args),
        create: (...args: unknown[]) => mockCreate(...args),
        update: (...args: unknown[]) => mockUpdate(...args),
        delete: (...args: unknown[]) => mockDelete(...args),
      },
    },
  },
}));

describe('/api/studio/layouts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists user studio layouts filtered by websiteId', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1' } },
      query: { websiteId: 'site-1' },
    });
    mockFindMany.mockResolvedValue([
      {
        id: 'l1',
        name: 'Exec',
        description: 'Desc',
        parameters: { templateId: 'executive-overview', websiteId: 'site-1', widgets: [] },
        updatedAt: new Date('2026-12-01T00:00:00Z'),
      },
      {
        id: 'l2',
        name: 'Other Site',
        description: '',
        parameters: { templateId: 'live-monitor', websiteId: 'site-2', widgets: [] },
        updatedAt: new Date('2026-12-01T00:00:00Z'),
      },
    ]);

    const res = await GET(new Request('http://localhost/api/studio/layouts?websiteId=site-1'));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.layouts).toHaveLength(1);
    expect(data.layouts[0].id).toBe('l1');
  });

  it('rejects saving layout for unauthorized websiteId', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1' } },
      body: {
        name: 'Custom',
        description: '',
        templateId: 'executive-overview',
        websiteId: 'site-forbidden',
        widgets: [],
      },
    });
    mockCanViewWebsite.mockResolvedValue(false);

    const res = await POST(new Request('http://localhost/api/studio/layouts', { method: 'POST' }));
    expect(res.status).toBe(401);
  });

  it('deletes layout only when owned by current user', async () => {
    mockParseRequest.mockResolvedValue({
      auth: { user: { id: 'u1' } },
      query: { id: 'l-other' },
    });
    mockFindUnique.mockResolvedValue({ id: 'l-other', userId: 'u2', type: 'studio' });

    const res = await DELETE(
      new Request('http://localhost/api/studio/layouts?id=l-other', { method: 'DELETE' }),
    );
    expect(res.status).toBe(401);
  });
});
