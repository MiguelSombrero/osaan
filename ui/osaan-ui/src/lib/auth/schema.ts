import type { BetterAuthOptions } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import type { Pool } from 'pg';
import { config } from '../config';

// Any number, as long as every replica takes the same one
const MIGRATION_LOCK = 4_815_162_342;

export interface Provisioned {
  /** Tables created in this run */
  created: string[];
  /** Tables that gained columns in this run */
  added: string[];
}

/**
 * Brings the `auth` schema to what the Better Auth options need: creates it
 * and its tables on a fresh database, and adds what is missing to one that has
 * them from an earlier version. It creates or alters nothing else, so it is safe
 * on a database that holds the services' data, and a second run changes nothing.
 *
 * Replicas starting together take turns on a PostgreSQL advisory lock.
 */
export async function provisionAuthSchema(
  pool: Pool,
  options: BetterAuthOptions
): Promise<Provisioned> {
  const lock = await pool.connect();
  try {
    await lock.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
    try {
      await lock.query(`CREATE SCHEMA IF NOT EXISTS "${config.postgres.schema}"`);
      const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(options);
      await runMigrations();
      return {
        created: toBeCreated.map((table) => table.table),
        added: toBeAdded.map((table) => table.table),
      };
    } finally {
      await lock.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]);
    }
  } finally {
    lock.release();
  }
}
