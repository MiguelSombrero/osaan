import { AsyncLocalStorage } from 'node:async_hooks';
import { RedisStore } from 'connect-redis';
import { appConfig } from '../config/env.js';
import { redis, redisEnabled } from '../config/redis.js';
import { ServiceUnavailableError } from '../utils/errors.js';

export const SESSION_NAME = 'osaan.sid';

// The `next` of the request whose session is being read
export const sessionReads = new AsyncLocalStorage();

const unavailable = cause => {
  console.error('[Session] Valkey did not answer:', cause.message);
  return new ServiceUnavailableError('Authentication is temporarily unavailable, try again');
};

// express-openid-connect takes a session it cannot read for no session at all,
// and then ends it: the entry is deleted and the cookie cleared. So a failed
// read answers 503 from here, and the library never gets a result to act on.
class SessionStore extends RedisStore {
  get(sid, callback) {
    const next = sessionReads.getStore();
    super.get(sid, (err, session) => (err ? next(unavailable(err)) : callback(null, session)));
  }

  set(sid, session, callback) {
    super.set(sid, session, err => callback(err && unavailable(err)));
  }

  destroy(sid, callback) {
    super.destroy(sid, err => callback(err && unavailable(err)));
  }
}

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

  const store = new SessionStore({ client: redis, prefix: 'osaan-admin:' });

  return { store, secret, cookie };
}
