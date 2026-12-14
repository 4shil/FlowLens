import debug from 'debug';
import { API_KEY_LAST_USED_INTERVAL, hashApiKey, isApiKeyBlockedPath } from '@/lib/api-key';
import {
  AUTH_SESSION_TTL,
  ROLE_PERMISSIONS,
  ROLES,
  SHARE_TOKEN_HEADER,
  SHARE_TOKEN_TYPE,
} from '@/lib/constants';
import { createAuthKey, hash, secret } from '@/lib/crypto';
import { createSecureToken, parseToken } from '@/lib/jwt';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { ensureArray } from '@/lib/utils';
import { getApiKeyByHash, updateApiKeyLastUsed } from '@/queries/prisma/apiKey';
import { getShare } from '@/queries/prisma/share';
import { getUser } from '@/queries/prisma/user';

const log = debug('umami:auth');

export function getBearerToken(request: Request) {
  const auth = request.headers.get('authorization');

  return auth?.split(' ')[1];
}

export async function checkApiKeyAuth(request: Request, token: string) {
  const { pathname } = new URL(request.url);

  if (isApiKeyBlockedPath(pathname)) {
    log('API key not allowed for path', pathname);
    return null;
  }

  const apiKey = await getApiKeyByHash(hashApiKey(token));

  if (!apiKey) {
    log('API key not found');
    return null;
  }

  const user: any = await getUser(apiKey.userId);

  if (!user?.id) {
    log('API key user not found');
    return null;
  }

  const lastUsedAt = apiKey.lastUsedAt?.getTime() ?? 0;

  if (Date.now() - lastUsedAt > API_KEY_LAST_USED_INTERVAL) {
    updateApiKeyLastUsed(apiKey.id).catch(e => log(e));
  }

  delete user.password;
  user.isAdmin = user.role === ROLES.admin;

  return {
    token,
    user,
    authType: 'api-key' as const,
    apiKey: { id: apiKey.id, name: apiKey.name },
  };
}

// Authentication is removed in this deployment: it is a single-user local
// app, so every request runs as the default admin user. Session tokens,
// passwords, API keys, 2FA and share tokens are no longer consulted by
// checkAuth (the helpers below are kept for the standalone auth/share/MCP
// endpoints that still reference them).
const DEFAULT_ADMIN_ID = '41e2b680-648e-4b09-bcd7-3e2b10c06264';

let defaultAdminAuth: Promise<any> | null = null;

function resolveDefaultAdminAuth() {
  if (!defaultAdminAuth) {
    defaultAdminAuth = (async () => {
      const select = {
        id: true,
        username: true,
        role: true,
        createdAt: true,
        twoFactorRequired: true,
      };

      try {
        const admin =
          (await prisma.client.user.findFirst({
            where: { deletedAt: null, OR: [{ role: ROLES.admin }, { username: 'admin' }] },
            orderBy: { createdAt: 'asc' },
            select,
          })) ??
          (await prisma.client.user.findFirst({
            where: { deletedAt: null },
            orderBy: { createdAt: 'asc' },
            select,
          }));

        if (admin) {
          return { ...admin, role: ROLES.admin, isAdmin: true };
        }
      } catch (e) {
        log(e);
      }

      return {
        id: DEFAULT_ADMIN_ID,
        username: 'admin',
        role: ROLES.admin,
        createdAt: new Date(),
        twoFactorRequired: false,
        isAdmin: true,
      };
    })();
  }

  return defaultAdminAuth;
}

export async function checkAuth(request: Request) {
  const user = await resolveDefaultAdminAuth();

  return {
    token: getBearerToken(request) ?? 'local',
    authKey: undefined,
    shareToken: null,
    user,
    authType: 'session' as const,
    twoFactorSetupPending: false,
    passwordChangeRequired: false,
  };
}

export async function saveAuth(data: any, expire = AUTH_SESSION_TTL) {
  const authKey = `auth:${createAuthKey()}`;

  if (redis.enabled) {
    // The TTL must be passed to set(): the client falls back to its own short
    // DEFAULT_TTL when called without one, which would expire the session.
    // It is stored alongside the session so refreshes can reuse the same window.
    await redis.client.set(authKey, { ...data, ttl: expire }, expire);
  }

  return createSecureToken({ authKey }, secret());
}

export async function createSessionToken(user: { id: string; role: string; password: string }) {
  // Bind token to password hash so a password change invalidates old tokens.
  const session = { userId: user.id, role: user.role, pwd: hash(user.password) };

  return redis.enabled ? saveAuth(session) : createSecureToken(session, secret());
}

export async function hasPermission(role: string, permission: string | string[]) {
  return ensureArray(permission).some(e => ROLE_PERMISSIONS[role]?.includes(e));
}

export async function parseShareToken(request: Request) {
  try {
    const token: any = parseToken(request.headers.get(SHARE_TOKEN_HEADER), secret());

    // Only accept tokens explicitly minted as share tokens. This prevents other
    // tokens signed with the same secret (e.g. the cache token from /api/send)
    // from being replayed as share tokens to gain analytics access.
    if (token?.type !== SHARE_TOKEN_TYPE) {
      return null;
    }

    // Share tokens are stateless and never expire, so the share they were minted
    // from is re-checked on every request. Deleting a share revokes its tokens.
    if (!token.shareId) {
      return null;
    }

    const share = await getShare(token.shareId);
    const entityId = token.boardId ?? token.websiteId;

    if (!share || share.shareType !== token.shareType || share.entityId !== entityId) {
      log('Share token rejected: share not found');
      return null;
    }

    // Use the current parameters rather than the ones captured at mint time, so
    // turning a section off takes effect for tokens that are already issued.
    return { ...token, parameters: share.parameters };
  } catch (e) {
    log(e);
    return null;
  }
}
