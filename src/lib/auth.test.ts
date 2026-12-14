import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AUTH_SESSION_TTL } from '@/lib/constants';
import { hash } from '@/lib/crypto';
import { createSecureToken, parseToken } from '@/lib/jwt';
import redis from '@/lib/redis';
import { getShare } from '@/queries/prisma/share';
import type {
  checkAuth as CheckAuth,
  createSessionToken as CreateSessionToken,
  parseShareToken as ParseShareToken,
} from './auth';

vi.hoisted(() => {
  process.env.APP_SECRET ??= 'test-app-secret';
});

vi.mock('@/lib/jwt', () => ({
  createSecureToken: vi.fn(),
  parseSecureToken: vi.fn(),
  parseToken: vi.fn(() => null),
}));

vi.mock('@/queries/prisma/user', () => ({
  getUser: vi.fn(),
}));

vi.mock('@/queries/prisma/share', () => ({
  getShare: vi.fn(),
}));

vi.mock('@/queries/prisma/apiKey', () => ({
  getApiKeyByHash: vi.fn(),
  updateApiKeyLastUsed: vi.fn(() => Promise.resolve()),
}));

const prismaMocks = vi.hoisted(() => ({
  findFirstUser: vi.fn(),
  findTwoFactorAuth: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      user: { findFirst: prismaMocks.findFirstUser },
      twoFactorAuth: { findUnique: prismaMocks.findTwoFactorAuth },
    },
  },
}));

vi.mock('@/lib/redis', () => ({
  default: {
    enabled: false,
    client: {
      get: vi.fn(),
      set: vi.fn(),
      expire: vi.fn().mockResolvedValue(true),
    },
  },
}));

const createSecureTokenMock = vi.mocked(createSecureToken);
const parseTokenMock = vi.mocked(parseToken);
const getShareMock = vi.mocked(getShare);
const redisMock = redis as unknown as {
  enabled: boolean;
  client: {
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    expire: ReturnType<typeof vi.fn>;
  };
};

let checkAuth: typeof CheckAuth;
let createSessionToken: typeof CreateSessionToken;
let parseShareToken: typeof ParseShareToken;

const DB_ADMIN = {
  id: 'admin-1',
  username: 'admin',
  role: 'admin',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  twoFactorRequired: false,
};

function plainRequest() {
  return new Request('http://localhost/api/test');
}

function authedRequest(token = 'secure-token') {
  return new Request('http://localhost/api/test', {
    headers: { authorization: `Bearer ${token}` },
  });
}

beforeEach(async () => {
  vi.resetModules();
  vi.unstubAllEnvs();
  parseTokenMock.mockReset();
  parseTokenMock.mockReturnValue(null);
  getShareMock.mockReset();
  createSecureTokenMock.mockReset();
  redisMock.enabled = false;
  redisMock.client.set.mockReset();
  prismaMocks.findFirstUser.mockReset();
  prismaMocks.findFirstUser.mockResolvedValue(DB_ADMIN);
  prismaMocks.findTwoFactorAuth.mockReset();

  ({ checkAuth, createSessionToken, parseShareToken } = await import('./auth'));
});

// Authentication is removed: checkAuth always returns the default admin user,
// regardless of tokens, passwords, API keys or 2FA state.
describe('checkAuth (authentication removed)', () => {
  test('returns the default admin user without any credentials', async () => {
    const result: any = await checkAuth(plainRequest());

    expect(result?.user?.id).toBe('admin-1');
    expect(result?.user?.username).toBe('admin');
    expect(result?.user?.role).toBe('admin');
    expect(result?.user?.isAdmin).toBe(true);
    expect(result?.authType).toBe('session');
    expect(result?.passwordChangeRequired).toBe(false);
    expect(result?.twoFactorSetupPending).toBe(false);
  });

  test('ignores invalid, expired or partial tokens', async () => {
    expect((await checkAuth(authedRequest('garbage')))?.user.id).toBe('admin-1');
    expect(
      (await checkAuth(authedRequest('umami_abcdefghijklmnopqrstuvwxyz012345')))?.user.id,
    ).toBe('admin-1');
  });

  test('does not expose a password on the returned user', async () => {
    const result: any = await checkAuth(plainRequest());

    expect(result.user).not.toHaveProperty('password');
  });

  test('promotes the first database user to admin when no admin exists', async () => {
    prismaMocks.findFirstUser.mockReset();
    prismaMocks.findFirstUser
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...DB_ADMIN, id: 'user-9', username: 'bob', role: 'user' });

    const result: any = await checkAuth(plainRequest());

    expect(result.user.id).toBe('user-9');
    expect(result.user.role).toBe('admin');
    expect(result.user.isAdmin).toBe(true);
  });

  test('falls back to a synthetic admin when the database has no users', async () => {
    prismaMocks.findFirstUser.mockReset();
    prismaMocks.findFirstUser.mockResolvedValue(null);

    const result: any = await checkAuth(plainRequest());

    expect(result.user.username).toBe('admin');
    expect(result.user.role).toBe('admin');
    expect(result.user.isAdmin).toBe(true);
  });

  test('falls back to a synthetic admin when the database lookup fails', async () => {
    prismaMocks.findFirstUser.mockReset();
    prismaMocks.findFirstUser.mockRejectedValue(new Error('database down'));

    const result: any = await checkAuth(plainRequest());

    expect(result.user.username).toBe('admin');
    expect(result.user.isAdmin).toBe(true);
  });
});

describe('parseShareToken', () => {
  const shareToken = {
    type: 'share',
    shareId: 'share-1',
    shareType: 1,
    websiteId: 'website-1',
    parameters: { overview: true, sessions: true },
  };

  function shareRequest() {
    return new Request('http://localhost/api/test', {
      headers: { 'x-umami-share-token': 'share-jwt', 'x-umami-share-context': '1' },
    });
  }

  beforeEach(() => {
    parseTokenMock.mockReturnValue(shareToken as any);
  });

  test('returns null when the share has been deleted', async () => {
    getShareMock.mockResolvedValue(null);

    expect(await parseShareToken(shareRequest())).toBeNull();
    expect(getShareMock).toHaveBeenCalledWith('share-1');
  });

  test('returns null when the share now points at a different entity', async () => {
    getShareMock.mockResolvedValue({
      id: 'share-1',
      shareType: 1,
      entityId: 'website-2',
      parameters: {},
    } as any);

    expect(await parseShareToken(shareRequest())).toBeNull();
  });

  test('returns null for a token without a shareId', async () => {
    parseTokenMock.mockReturnValue({ type: 'share', websiteId: 'website-1' } as any);

    expect(await parseShareToken(shareRequest())).toBeNull();
    expect(getShareMock).not.toHaveBeenCalled();
  });

  test('accepts a live share and uses its current parameters', async () => {
    getShareMock.mockResolvedValue({
      id: 'share-1',
      shareType: 1,
      entityId: 'website-1',
      parameters: { overview: true, sessions: false },
    } as any);

    const result: any = await parseShareToken(shareRequest());

    expect(result?.websiteId).toBe('website-1');
    expect(result?.parameters).toEqual({ overview: true, sessions: false });
  });
});

describe('createSessionToken', () => {
  const NEW_PASSWORD_HASH = '$2b$10$newpasswordhashvalue';

  test('issues a stateless session bound to the password', async () => {
    createSecureTokenMock.mockImplementation(payload => payload as any);

    const session: any = await createSessionToken({
      id: 'user-1',
      role: 'user',
      password: NEW_PASSWORD_HASH,
    });

    expect(createSecureTokenMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        role: 'user',
        pwd: hash(NEW_PASSWORD_HASH),
      }),
      expect.anything(),
    );
    expect(session.userId).toBe('user-1');
  });

  test('stores a Redis session bound to the new password', async () => {
    redisMock.enabled = true;
    createSecureTokenMock.mockReturnValue('redis-session-token' as any);

    const token = await createSessionToken({
      id: 'user-1',
      role: 'user',
      password: NEW_PASSWORD_HASH,
    });

    expect(token).toBe('redis-session-token');
    expect(redisMock.client.set).toHaveBeenCalledWith(
      expect.stringMatching(/^auth:/),
      expect.objectContaining({ userId: 'user-1', role: 'user', pwd: hash(NEW_PASSWORD_HASH) }),
      AUTH_SESSION_TTL,
    );
  });
});
