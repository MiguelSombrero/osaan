import { RedisStore } from 'connect-redis';
import { appConfig } from '../config/env.js';
import { redis, redisEnabled } from '../config/redis.js';

// express-openid-connect keeps the session itself: in Valkey through this
// store when Redis is on, otherwise in an encrypted cookie. connect-redis
// builds on express-session's Store, so express-session stays a dependency.
export function createSession() {
  const cookie = { httpOnly: true, sameSite: 'Lax', secure: appConfig.session.cookieSecure };
  const secret = appConfig.session.secret || 'dev-secret';

  if (!redisEnabled || !redis) {
    console.warn('[Session] Redis is off: the session is kept in an encrypted cookie');
    return { secret, cookie };
  }

  console.log('[Session] Redis store enabled (secure cookie:', cookie.secure, ')');

  const store = new RedisStore({ client: redis, prefix: 'osaan-admin:' });

  return { store, secret, cookie };
}
