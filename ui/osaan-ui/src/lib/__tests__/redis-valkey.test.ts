// @vitest-environment node
// The sessions kept in a real Valkey, on the image Compose and k3d run.
// Needs Docker.
import { createClient } from 'redis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { decode } from 'next-auth/jwt';
import { loadWithRedis, startValkey, VALKEY_IMAGE } from '@/test/valkey';

const SECRET = 'a-test-secret-of-sufficient-length';
const DAY = 24 * 60 * 60;
const tokens = {
  sub: 'liisa',
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  idToken: 'id-token',
  expiresAt: 1_900_000_000,
  roles: ['USER'],
};

let valkey: Awaited<ReturnType<typeof startValkey>>;
let inspector: ReturnType<typeof createClient>;
let redis: Awaited<ReturnType<typeof loadWithRedis>>['redis'];
let auth: Awaited<ReturnType<typeof loadWithRedis>>['auth'];

beforeAll(async () => {
  valkey = await startValkey();
  ({ redis, auth } = await loadWithRedis({
    REDIS_ENABLED: 'true',
    REDIS_HOST: valkey.host,
    REDIS_PORT: String(valkey.port),
  }));
  inspector = createClient({ socket: { host: valkey.host, port: valkey.port } });
  await inspector.connect();
}, 120_000);

afterAll(async () => {
  await redis?.closeRedisClient();
  await inspector?.quit();
  await valkey?.container.stop();
  vi.unstubAllEnvs();
}, 60_000);

describe(`sessions in Valkey (${VALKEY_IMAGE})`, () => {
  it('stores the tokens under the session key, out of the cookie, and reads them back', async () => {
    const cookie = await auth.authOptions.jwt!.encode!({ token: tokens, secret: SECRET });

    const inCookie = await decode({ token: cookie, secret: SECRET });
    expect(inCookie).toMatchObject({ sub: 'liisa', sessionKey: 'auth:session:liisa' });
    expect(inCookie).not.toHaveProperty('accessToken');

    const stored = JSON.parse((await inspector.get('auth:session:liisa'))!);
    expect(stored).toEqual({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      idToken: 'id-token',
      expiresAt: 1_900_000_000,
      roles: ['USER'],
    });

    const decoded = await auth.authOptions.jwt!.decode!({ token: cookie, secret: SECRET });
    expect(decoded).toMatchObject({ sub: 'liisa', ...stored });
  });

  it('keeps the session for one day', async () => {
    await auth.authOptions.jwt!.encode!({ token: tokens, secret: SECRET });

    const ttl = await inspector.ttl('auth:session:liisa');
    expect(ttl).toBeGreaterThan(DAY - 10);
    expect(ttl).toBeLessThanOrEqual(DAY);
  });

  it('writes a value with an expiry that Valkey then drops', async () => {
    const client = (await redis.getRedisClient())!;

    await client.setEx('expiring', 1, 'soon gone');
    expect(await client.get('expiring')).toBe('soon gone');
    expect(await client.ttl('expiring')).toBe(1);

    await vi.waitFor(async () => expect(await client.get('expiring')).toBeNull(), {
      timeout: 5000,
      interval: 100,
    });
  });

  it('reads the session as missing once it has expired', async () => {
    const cookie = await auth.authOptions.jwt!.encode!({ token: tokens, secret: SECRET });
    await inspector.expire('auth:session:liisa', 1);
    await vi.waitFor(async () => expect(await inspector.exists('auth:session:liisa')).toBe(0), {
      timeout: 5000,
      interval: 100,
    });

    const decoded = await auth.authOptions.jwt!.decode!({ token: cookie, secret: SECRET });
    expect(decoded).toMatchObject({ sub: 'liisa', sessionKey: 'auth:session:liisa' });
    expect(decoded).not.toHaveProperty('accessToken');
  });

  it('deletes the session on sign-out', async () => {
    await auth.authOptions.jwt!.encode!({ token: tokens, secret: SECRET });
    expect(await inspector.exists('auth:session:liisa')).toBe(1);

    await auth.authOptions.events!.signOut!({ token: tokens, session: {} as never });

    expect(await inspector.exists('auth:session:liisa')).toBe(0);
  });

  it('shares one client between callers', async () => {
    expect(await redis.getRedisClient()).toBe(await redis.getRedisClient());
  });
});
