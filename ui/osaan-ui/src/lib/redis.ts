import { createClient, RedisClientType } from 'redis';
import { config, isRedisEnabled } from './config';

// Valkey is a convenience for the session, never a reason for a request to
// hang: every wait on it is bounded, and callers fall back when it is away.
const CONNECT_TIMEOUT_MS = 2000;
const COMMAND_TIMEOUT_MS = 2000;
const MAX_RECONNECT_DELAY_MS = 2000;
// How long the first callers wait for a connection that is still being made
const FIRST_CONNECT_WAIT_MS = 2000;

let redis: RedisClientType | null = null;
let firstConnect: Promise<unknown> | null = null;

function createRedisClient(): RedisClientType {
  const client: RedisClientType = createClient({
    socket: {
      host: config.redis.host,
      port: config.redis.port,
      connectTimeout: CONNECT_TIMEOUT_MS,
      // Keeps trying for as long as the process runs, so Valkey coming back
      // is noticed without a restart
      reconnectStrategy: (retries) => Math.min(retries * 200, MAX_RECONNECT_DELAY_MS),
    },
    username: config.redis.username,
    password: config.redis.password,
    // While the connection is down a command fails at once instead of
    // queueing until it returns
    disableOfflineQueue: true,
    // rejectInFlight: also a command already sent, to a Valkey that went silent
    commandOptions: { timeout: COMMAND_TIMEOUT_MS, rejectInFlight: true },
  });

  client.on('error', (err: Error) => {
    console.error('[Redis] Client error:', err.message);
  });
  client.on('ready', () => {
    console.log('[Redis] Connected successfully');
  });
  client.on('end', () => {
    console.warn('[Redis] Disconnected');
  });

  return client;
}

/**
 * The shared Valkey client, or null when Redis is disabled or Valkey cannot
 * be reached right now. It never waits more than a couple of seconds, and
 * the client reconnects in the background, so a later call gets it back.
 */
export async function getRedisClient(): Promise<RedisClientType | null> {
  if (!isRedisEnabled) {
    console.warn('[Redis] Redis is disabled');
    return null;
  }

  if (!redis) {
    const client = createRedisClient();
    redis = client;
    firstConnect = client.connect().then(
      () => console.log('[Redis] Client initialized'),
      (error: unknown) => {
        // A refused login or the like: start over on the next call
        console.error('[Redis] Failed to connect:', error);
        if (redis === client) redis = null;
        client.destroy();
      }
    );
  }

  if (redis?.isReady) return redis;

  // Only the first callers wait for the connection being made. After that,
  // Valkey being away answers at once, until the client reconnects.
  const pending = firstConnect;
  if (pending) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, FIRST_CONNECT_WAIT_MS);
    });
    await Promise.race([pending, timeout]);
    clearTimeout(timer);
    if (!redis?.isReady) firstConnect = null;
  }

  return redis?.isReady ? redis : null;
}

/** Closes the connection, for a clean shutdown and for tests */
export async function closeRedisClient(): Promise<void> {
  const client = redis;
  redis = null;
  firstConnect = null;
  if (!client?.isOpen) return;
  // A graceful close waits for Valkey, which may not be answering
  if (client.isReady) await client.close();
  else client.destroy();
}
