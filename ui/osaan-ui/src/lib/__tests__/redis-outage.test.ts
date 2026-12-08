// @vitest-environment node
// What callers see while Valkey is stopped or not there yet, and after it
// returns. Starts and stops a real container, so it needs Docker.
import { createServer, Server, Socket } from 'node:net';
import { createClient } from 'redis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GenericContainer, Wait } from 'testcontainers';
import { loadWithRedis, startValkey, VALKEY_IMAGE } from '@/test/valkey';

// A request that waits longer than this on Valkey is hung, not slow
const BOUND_MS = 5000;

let valkey: Awaited<ReturnType<typeof startValkey>>;
let redis: Awaited<ReturnType<typeof loadWithRedis>>['redis'];
let storage: Awaited<ReturnType<typeof loadWithRedis>>['storage'];

/** Settles with how the call ended, or 'hung' when it outlasts the bound */
async function settle<T>(call: T | PromiseLike<T>): Promise<{ value?: T; hung: boolean; ms: number }> {
  const started = Date.now();
  const hung = Symbol('hung');
  const result = await Promise.race([
    Promise.resolve(call).then(
      (value) => ({ value }),
      () => ({ value: undefined })
    ),
    new Promise<typeof hung>((resolve) => setTimeout(() => resolve(hung), BOUND_MS)),
  ]);
  return { ...(result === hung ? { hung: true } : { hung: false, ...result }), ms: Date.now() - started };
}

beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe(`Valkey stopped and started again (${VALKEY_IMAGE})`, () => {
  beforeAll(async () => {
    valkey = await startValkey();
    ({ redis, storage } = await loadWithRedis({
      REDIS_ENABLED: 'true',
      REDIS_HOST: valkey.host,
      REDIS_PORT: String(valkey.port),
    }));
  }, 120_000);

  afterAll(async () => {
    await redis?.closeRedisClient();
    await valkey?.container.stop();
  }, 60_000);

  it('stores the session while Valkey is up', async () => {
    await storage.set('token', 'session', 3600);
    expect(await storage.get('token')).toBe('session');
  });

  it('answers within a bound while Valkey is stopped: a failed read, no wait', async () => {
    await valkey.container.stop({ timeout: 1, remove: false });

    const read = await settle(storage.get('token'));
    expect(read.hung).toBe(false);
    expect(read.ms).toBeLessThan(3000);
    // Not "no such session": that would sign the user out
    await expect(storage.get('token')).rejects.toThrow();

    // A session that could not be stored must not be handed out
    const write = await settle(storage.set('token-2', 'session', 3600));
    expect(write.hung).toBe(false);
    expect(write.ms).toBeLessThan(3000);
    await expect(storage.set('token-2', 'session', 3600)).rejects.toThrow();

    const removed = await settle(storage.delete('token'));
    expect(removed.hung).toBe(false);

    // A rate-limit count that cannot be made lets the request through, so the
    // app's other /api/auth calls do not fail as well
    const counted = await settle(storage.increment('limit', 10));
    expect(counted.hung).toBe(false);
    expect(counted.ms).toBeLessThan(3000);
    expect(counted.value).toBe(0);
  }, 30_000);

  it('serves the sessions again once Valkey is back', async () => {
    await valkey.container.restart({ timeout: 1 });
    const inspector = createClient({ socket: { host: valkey.host, port: valkey.port } });
    await inspector.connect();

    try {
      await vi.waitFor(
        async () => {
          await settle(storage.set('token-3', 'session', 3600));
          expect(await inspector.get('auth:token-3')).toBe('session');
        },
        { timeout: 20_000, interval: 500 }
      );
    } finally {
      await inspector.quit();
    }
  }, 45_000);
});

describe('Valkey not running when the client is first asked for', () => {
  let started: Awaited<ReturnType<typeof startValkey>>['container'] | undefined;
  let port: number;

  beforeAll(async () => {
    // Reserve an address nothing listens on, then run Valkey there later
    const reserved = await startValkey();
    port = reserved.port;
    await reserved.container.stop({ timeout: 1 });
    ({ redis, storage } = await loadWithRedis({
      REDIS_ENABLED: 'true',
      REDIS_HOST: reserved.host,
      REDIS_PORT: String(port),
    }));
  }, 120_000);

  afterAll(async () => {
    await redis?.closeRedisClient();
    await started?.stop();
  }, 60_000);

  it('gives no client within a bound, and each call after that is quick', async () => {
    const first = await settle(redis.getRedisClient());
    expect(first.hung).toBe(false);
    expect(first.value ?? null).toBeNull();

    const second = await settle(redis.getRedisClient());
    expect(second.hung).toBe(false);
    expect(second.value ?? null).toBeNull();
    expect(second.ms).toBeLessThan(1000);
  }, 30_000);

  it('gives a working client once Valkey is up', async () => {
    started = await new GenericContainer(VALKEY_IMAGE)
      .withExposedPorts({ container: 6379, host: port })
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();

    await vi.waitFor(
      async () => {
        const client = await redis.getRedisClient();
        expect(client).not.toBeNull();
        expect(await client!.ping()).toBe('PONG');
      },
      { timeout: 20_000, interval: 500 }
    );
  }, 60_000);
});

describe('Valkey that accepts the connection and never answers', () => {
  let silent: Server;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    silent = createServer((socket) => sockets.push(socket)).listen(0, '127.0.0.1');
    await new Promise((resolve) => silent.once('listening', resolve));
    ({ redis, storage } = await loadWithRedis({
      REDIS_ENABLED: 'true',
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: String((silent.address() as { port: number }).port),
    }));
  });

  afterAll(async () => {
    await redis?.closeRedisClient();
    sockets.forEach((socket) => socket.destroy());
    silent.close();
  });

  it('gives no client within a bound and fails the read', async () => {
    const client = await settle(redis.getRedisClient());
    expect(client.hung).toBe(false);
    expect(client.value ?? null).toBeNull();

    const read = await settle(storage.get('token'));
    expect(read.hung).toBe(false);
    await expect(storage.get('token')).rejects.toThrow();
  }, 30_000);
});
