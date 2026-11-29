import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { appConfig } from '../config/env.js';
import { redis, redisEnabled } from '../config/redis.js';

export function createSession() {
  const cookie = { httpOnly: true, sameSite: 'Lax', secure: appConfig.session.cookieSecure };
  const secret = appConfig.session.secret || 'dev-secret';

  if (!redisEnabled || !redis) {
    // Without a store, express-openid-connect keeps the session in an encrypted cookie
    console.warn('[Session] Redis is off: the session is kept in an encrypted cookie');
    return { secret, cookie };
  }

  console.log('[Session] Redis store enabled (secure cookie:', cookie.secure, ')');

  const store = new RedisStore({
    client: redis,
    prefix: 'osaan',
  });

  const sessionMiddleware = session({
    name: 'osaan.sid',
    store,
    secret,
    resave: false,
    saveUninitialized: false,
    cookie,
  });

  return { sessionMiddleware, store, secret, cookie };
}
