import type { SecondaryStorage } from 'better-auth';
import { getRedisClient } from '../redis';

// Keys are prefixed so that the sessions cannot collide with whatever else
// shares the Valkey deployment.
const PREFIX = 'auth:';

/**
 * Better Auth's session store, kept in the Valkey the User UI already uses
 * (`getRedisClient()` in `redis.ts`, which bounds every wait).
 *
 * While Valkey is away a read answers "no such session", so the user is
 * treated as signed out and nothing waits on it. A write that cannot be made
 * throws, so that a sign-in which could not store its session fails instead of
 * handing out a cookie that names nothing. Removing a session is best effort:
 * its expiry in Valkey ends it if Valkey was away.
 */
export const valkeySecondaryStorage: SecondaryStorage = {
  async get(key) {
    try {
      const client = await getRedisClient();
      return client ? await client.get(PREFIX + key) : null;
    } catch (error) {
      console.error('[Auth] Failed to read from Valkey:', error);
      return null;
    }
  },

  async getAndDelete(key) {
    try {
      const client = await getRedisClient();
      return client ? await client.getDel(PREFIX + key) : null;
    } catch (error) {
      console.error('[Auth] Failed to read and delete from Valkey:', error);
      return null;
    }
  },

  async set(key, value, ttl) {
    const client = await getRedisClient();
    if (!client) throw new Error('Valkey is not available');
    if (ttl) await client.set(PREFIX + key, value, { EX: Math.ceil(ttl) });
    else await client.set(PREFIX + key, value);
  },

  async delete(key) {
    try {
      const client = await getRedisClient();
      if (client) await client.del(PREFIX + key);
    } catch (error) {
      console.error('[Auth] Failed to remove from Valkey:', error);
    }
  },

  // Counts a rate-limited request. While Valkey is away the request is let
  // through (0 is under every limit): refusing would fail every /api/auth call,
  // get-session included, though a read there is already "signed out", and a
  // sign-in cannot finish without Valkey anyway.
  async increment(key, ttl) {
    try {
      const client = await getRedisClient();
      if (!client) return 0;
      const [count] = await client
        .multi()
        .incr(PREFIX + key)
        .expire(PREFIX + key, Math.ceil(ttl), 'NX')
        .exec();
      return Number(count);
    } catch (error) {
      console.error('[Auth] Failed to count a request in Valkey:', error);
      return 0;
    }
  },
};
