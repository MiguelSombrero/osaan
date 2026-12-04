import { Pool } from 'pg';
import { config } from '../config';

let pool: Pool | undefined;

/**
 * The PostgreSQL pool Better Auth keeps its accounts in. Every connection
 * resolves unqualified names in the `auth` schema, so the tables Better Auth
 * creates there sit apart from the services' tables, which stay in `public`.
 */
export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: config.postgres.host,
      port: config.postgres.port,
      database: config.postgres.database,
      user: config.postgres.user,
      password: config.postgres.password,
      // Over TLS, the certificate and the host name are checked. The cluster CA is
      // one of the CAs Node trusts: the pod's NODE_EXTRA_CA_CERTS adds it.
      ssl: config.postgres.ssl ? { rejectUnauthorized: true } : undefined,
      max: 5,
      // A request must fail, not hang, when PostgreSQL is away
      connectionTimeoutMillis: 5000,
      statement_timeout: 10_000,
      options: `-c search_path=${config.postgres.schema}`,
    });
    // An idle connection that PostgreSQL drops emits this; unhandled it ends the process
    pool.on('error', (error) => console.error('[Auth] PostgreSQL pool error:', error.message));
  }
  return pool;
}

export async function closePool(): Promise<void> {
  const closing = pool;
  pool = undefined;
  await closing?.end();
}
