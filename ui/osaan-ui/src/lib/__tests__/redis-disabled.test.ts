// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWithRedis } from '@/test/valkey';

// The local run, with REDIS_ENABLED off: nothing connects, and the sessions
// are kept in PostgreSQL by Better Auth instead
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

  it('fails a read and shrugs off a removal without a client', async () => {
    const { storage } = await loadWithRedis({ REDIS_ENABLED: 'false', REDIS_PORT: '1' });

    await expect(storage.get('session-token')).rejects.toThrow('Valkey is not available');
    await expect(storage.delete('session-token')).resolves.toBeUndefined();
  });

  it('refuses to store a session it cannot keep', async () => {
    const { storage } = await loadWithRedis({ REDIS_ENABLED: 'false', REDIS_PORT: '1' });

    await expect(storage.set('session-token', '{}', 60)).rejects.toThrow('Valkey is not available');
  });
});
