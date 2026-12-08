// @vitest-environment node
// Better Auth's session store in a real Valkey, on the image Compose and k3d
// run. Needs Docker.
import { readFileSync } from 'node:fs';
import { createClient } from 'redis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWithRedis, startValkey, VALKEY_IMAGE } from '@/test/valkey';

let valkey: Awaited<ReturnType<typeof startValkey>>;
let inspector: ReturnType<typeof createClient>;
let redis: Awaited<ReturnType<typeof loadWithRedis>>['redis'];
let storage: Awaited<ReturnType<typeof loadWithRedis>>['storage'];

// The users as k3d declares them: default is off, and the app's own user is held
// to its keys and commands. The inspector is the test's own look at them.
const acl = readFileSync(
  new URL('../../../../../argocd/apps/valkey-app.yaml', import.meta.url),
  'utf8'
);
const rulesOf = (user: string) =>
  acl.match(new RegExp(`^ +${user}:\\n(?: +#.*\\n)* +permissions: "(.+)"`, 'm'))![1].split(' ');
const APP = { username: 'osaan-ui', password: 'app-test' };
const INSPECTOR = { username: 'inspector', password: 'inspector-test' };

beforeAll(async () => {
  valkey = await startValkey([
    '--user', 'default', 'on', '>unused', ...rulesOf('default'),
    '--user', APP.username, 'on', `>${APP.password}`, ...rulesOf(APP.username),
    '--user', INSPECTOR.username, 'on', `>${INSPECTOR.password}`, '~*', '+@all',
  ]);
  ({ redis, storage } = await loadWithRedis({
    REDIS_ENABLED: 'true',
    REDIS_HOST: valkey.host,
    REDIS_PORT: String(valkey.port),
    REDIS_USERNAME: APP.username,
    REDIS_PASSWORD: APP.password,
  }));
  inspector = createClient({
    socket: { host: valkey.host, port: valkey.port },
    username: INSPECTOR.username,
    password: INSPECTOR.password,
  });
  await inspector.connect();
}, 120_000);

afterAll(async () => {
  await redis?.closeRedisClient();
  await inspector?.quit();
  await valkey?.container.stop();
  vi.unstubAllEnvs();
}, 60_000);

describe(`sessions in Valkey (${VALKEY_IMAGE})`, () => {
  it('stores a session under a prefixed key and reads it back', async () => {
    await storage.set('token-1', '{"session":1}', 3600);

    expect(await inspector.get('auth:token-1')).toBe('{"session":1}');
    expect(await storage.get('token-1')).toBe('{"session":1}');
  });

  it('keeps the session for the time it is given', async () => {
    await storage.set('token-ttl', 'x', 86_400);

    const ttl = await inspector.ttl('auth:token-ttl');
    expect(ttl).toBeGreaterThan(86_400 - 10);
    expect(ttl).toBeLessThanOrEqual(86_400);
  });

  it('reads a session as missing once Valkey has expired it', async () => {
    await storage.set('token-short', 'x', 1);
    expect(await storage.get('token-short')).toBe('x');

    await vi.waitFor(async () => expect(await storage.get('token-short')).toBeNull(), {
      timeout: 5000,
      interval: 100,
    });
  });

  it('removes the session on sign-out', async () => {
    await storage.set('token-out', 'x', 3600);

    await storage.delete('token-out');

    expect(await inspector.exists('auth:token-out')).toBe(0);
    expect(await storage.get('token-out')).toBeNull();
  });

  it('hands a value over once with getAndDelete', async () => {
    await storage.set('token-once', 'x', 3600);

    expect(await storage.getAndDelete('token-once')).toBe('x');
    expect(await storage.getAndDelete('token-once')).toBeNull();
  });

  it('counts within a window that ends when it was first opened', async () => {
    expect(await storage.increment('counter', 60)).toBe(1);
    expect(await storage.increment('counter', 60)).toBe(2);
    expect(await inspector.ttl('auth:counter')).toBeGreaterThan(50);
  });

  it('leaves other keys in the same Valkey alone', async () => {
    await inspector.set('someone-else', 'theirs');
    await storage.delete('someone-else');

    expect(await inspector.get('someone-else')).toBe('theirs');
  });

  it('shares one client between callers', async () => {
    expect(await redis.getRedisClient()).toBe(await redis.getRedisClient());
  });
});
