import { createClient } from 'redis';
import { appConfig } from './env.js';

const { redis: redisConfig } = appConfig;

let redis = null;

if (redisConfig.enabled) {
  redis = createClient({
    socket: {
      host: redisConfig.host,
      port: redisConfig.port,
    },
    username: redisConfig.username,
    password: redisConfig.password,
    // A session that cannot be read is answered 503 at once: nothing queues
    // while the connection is down, or waits on a Valkey that went silent
    disableOfflineQueue: true,
    commandOptions: { timeout: 2000, rejectInFlight: true },
  });

  redis.on('error', (err) => console.error('[Redis] error', err));
  redis.on('connect', () => console.log('[Redis] connected'));

  redis
    .connect()
    .catch((err) => console.error('[Redis] Failed to connect', err));
}

export { redis };
export const redisEnabled = redisConfig.enabled;
