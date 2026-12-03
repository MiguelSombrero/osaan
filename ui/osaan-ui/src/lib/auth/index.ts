import { betterAuth } from 'better-auth';
import { config, isKeycloakEnabled, isRedisEnabled } from '../config';
import { getPool } from './database';
import { createAuthOptions } from './options';
import { provisionAuthSchema } from './schema';
import { valkeySecondaryStorage } from './secondary-storage';

function createAuth() {
  return betterAuth(
    createAuthOptions(getPool(), isRedisEnabled ? valkeySecondaryStorage : undefined)
  );
}

export type Auth = ReturnType<typeof createAuth>;

let ready: Promise<Auth> | undefined;

/**
 * The Better Auth instance, once its schema is in PostgreSQL. It is made on
 * first use, never on import, so sign-in off needs no database and a build
 * touches none. The first call provisions the schema; when that fails (say
 * PostgreSQL is not up yet) the failure is not kept and the next call tries
 * again.
 */
export function getAuth(): Promise<Auth> {
  if (!isKeycloakEnabled) {
    return Promise.reject(new Error('Sign-in is disabled (KEYCLOAK_ENABLED is not true)'));
  }
  if (!ready) {
    const attempt = (async () => {
      const auth = createAuth();
      const { created, added } = await provisionAuthSchema(getPool(), auth.options);
      if (created.length || added.length) {
        console.log(
          `[Auth] Schema "${config.postgres.schema}": created [${created.join(', ')}], added columns to [${added.join(', ')}]`
        );
      }
      return auth;
    })();
    ready = attempt;
    attempt.catch((error) => {
      console.error('[Auth] Failed to provision the auth schema:', error);
      if (ready === attempt) ready = undefined;
    });
  }
  return ready;
}

/** Forgets the instance and closes its connections, for a clean shutdown and for tests */
export async function resetAuth(): Promise<void> {
  ready = undefined;
  const { closePool } = await import('./database');
  await closePool();
}
