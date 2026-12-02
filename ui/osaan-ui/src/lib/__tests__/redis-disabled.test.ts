// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decode } from 'next-auth/jwt';
import { loadWithRedis } from '@/test/valkey';

const SECRET = 'a-test-secret-of-sufficient-length';
const tokens = { sub: 'liisa', accessToken: 'access', refreshToken: 'refresh', roles: ['USER'] };

// The local run, with REDIS_ENABLED off: nothing connects and sign-in still works
describe('with Redis disabled', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('gives no client and opens no connection', async () => {
    const { redis } = await loadWithRedis({ REDIS_ENABLED: 'false', REDIS_PORT: '1' });

    expect(await redis.getRedisClient()).toBeNull();
  });

  it('keeps the tokens in the session cookie and reads them back', async () => {
    const { auth } = await loadWithRedis({ REDIS_ENABLED: 'false', REDIS_PORT: '1' });

    const cookie = await auth.authOptions.jwt!.encode!({ token: tokens, secret: SECRET });
    const inCookie = await decode({ token: cookie, secret: SECRET });
    expect(inCookie).toMatchObject({ accessToken: 'access', refreshToken: 'refresh' });
    expect(inCookie).not.toHaveProperty('sessionKey');

    const decoded = await auth.authOptions.jwt!.decode!({ token: cookie, secret: SECRET });
    expect(decoded).toMatchObject({ sub: 'liisa', accessToken: 'access', roles: ['USER'] });
  });

  it('signs out without a Redis client', async () => {
    const { auth } = await loadWithRedis({ REDIS_ENABLED: 'false', REDIS_PORT: '1' });

    await expect(
      auth.authOptions.events!.signOut!({ token: tokens, session: {} as never })
    ).resolves.toBeUndefined();
  });
});
