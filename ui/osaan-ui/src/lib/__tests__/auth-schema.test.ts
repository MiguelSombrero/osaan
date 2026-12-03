// @vitest-environment node
// Provisioning the auth schema on a real PostgreSQL, on the image Compose
// runs: on a fresh database, on one that already holds the services' data, and
// on one provisioned by an earlier version. Needs Docker.
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { POSTGRES_IMAGE, postgresEnv, startPostgres, type StartedPostgres } from '@/test/postgres';

const AUTH_ENV = {
  KEYCLOAK_ENABLED: 'true',
  KEYCLOAK_ISSUER: 'http://localhost:1/realms/osaan',
  KEYCLOAK_CLIENT_ID: 'osaan-ui',
  KEYCLOAK_CLIENT_SECRET: 'secret',
  BETTER_AUTH_SECRET: 'a-test-secret-of-sufficient-length-for-auth',
  BETTER_AUTH_URL: 'http://localhost:3000',
  REDIS_ENABLED: 'false',
};

async function load(postgres: StartedPostgres) {
  vi.resetModules();
  for (const [name, value] of Object.entries({ ...AUTH_ENV, ...postgresEnv(postgres) })) {
    vi.stubEnv(name, value);
  }
  const database = await import('@/lib/auth/database');
  const options = (await import('@/lib/auth/options')).createAuthOptions(database.getPool());
  const { provisionAuthSchema } = await import('@/lib/auth/schema');
  return { database, provision: () => provisionAuthSchema(database.getPool(), options) };
}

function adminPool(postgres: StartedPostgres): Pool {
  const env = postgresEnv(postgres);
  return new Pool({
    host: postgres.host,
    port: postgres.port,
    database: env.POSTGRES_DB,
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
  });
}

async function tables(pool: Pool, schema: string): Promise<string[]> {
  const { rows } = await pool.query<{ table_name: string }>(
    'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name',
    [schema]
  );
  return rows.map((row) => row.table_name);
}

async function columns(pool: Pool, schema: string, table: string): Promise<string[]> {
  const { rows } = await pool.query<{ column_name: string }>(
    'SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2',
    [schema, table]
  );
  return rows.map((row) => row.column_name);
}

afterAll(() => {
  vi.unstubAllEnvs();
});

describe(`auth schema on a fresh PostgreSQL (${POSTGRES_IMAGE})`, () => {
  let postgres: StartedPostgres;
  let admin: Pool;

  beforeAll(async () => {
    postgres = await startPostgres();
    admin = adminPool(postgres);
  }, 120_000);

  afterAll(async () => {
    await admin?.end();
    await postgres?.container.stop();
  }, 60_000);

  it('creates the schema and the Better Auth tables, and nothing in public', async () => {
    const { database, provision } = await load(postgres);

    const result = await provision();

    expect(result.created).toEqual(expect.arrayContaining(['user', 'session', 'account']));
    expect(await tables(admin, 'auth')).toEqual(expect.arrayContaining(['user', 'session', 'account']));
    expect(await tables(admin, 'public')).toEqual([]);
    await database.closePool();
  });

  it('changes nothing the second time', async () => {
    const { database, provision } = await load(postgres);

    expect(await provision()).toEqual({ created: [], added: [] });
    await database.closePool();
  });

  it('adds a column that an earlier version did not have', async () => {
    await admin.query('ALTER TABLE auth.session DROP COLUMN roles');
    const { database, provision } = await load(postgres);

    const result = await provision();

    expect(result.added).toEqual(['session']);
    expect(await columns(admin, 'auth', 'session')).toContain('roles');
    await database.closePool();
  });

  it('survives replicas provisioning at the same time', async () => {
    await admin.query('DROP SCHEMA IF EXISTS auth CASCADE');
    // Each load resets the module registry, so each replica has a pool of its own
    const replicas = [await load(postgres), await load(postgres), await load(postgres)];
    const results = await Promise.allSettled(replicas.map((replica) => replica.provision()));

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect(await tables(admin, 'auth')).toEqual(expect.arrayContaining(['user', 'session', 'account']));
    await Promise.all(replicas.map((replica) => replica.database.closePool()));
  });
});

describe(`auth schema on a PostgreSQL that already holds application data (${POSTGRES_IMAGE})`, () => {
  let postgres: StartedPostgres;
  let admin: Pool;

  const snapshot = async () => ({
    employees: (await admin.query('SELECT * FROM public.employees ORDER BY id')).rows,
    // A table named like Better Auth's own, in the services' schema
    publicUser: (await admin.query('SELECT * FROM public."user" ORDER BY id')).rows,
    skills: (await admin.query('SELECT * FROM competence.skills ORDER BY id')).rows,
    tables: { public: await tables(admin, 'public'), competence: await tables(admin, 'competence') },
  });

  beforeAll(async () => {
    postgres = await startPostgres();
    admin = adminPool(postgres);
    await admin.query(`
      CREATE TABLE public.employees (id int PRIMARY KEY, name text NOT NULL);
      INSERT INTO public.employees VALUES (1, 'Mikko'), (2, 'Liisa');
      CREATE TABLE public."user" (id int PRIMARY KEY, note text);
      INSERT INTO public."user" VALUES (1, 'not Better Auth''s');
      CREATE SCHEMA competence;
      CREATE TABLE competence.skills (id int PRIMARY KEY, name text);
      INSERT INTO competence.skills VALUES (1, 'Java'), (2, 'Kotlin');
    `);
  }, 120_000);

  afterAll(async () => {
    await admin?.end();
    await postgres?.container.stop();
  }, 60_000);

  it('adds the auth schema and leaves the other schemas and their data as they were', async () => {
    const before = await snapshot();
    const { database, provision } = await load(postgres);

    const result = await provision();

    expect(result.created).toEqual(expect.arrayContaining(['user', 'session', 'account']));
    expect(await snapshot()).toEqual(before);
    expect(await tables(admin, 'auth')).toEqual(expect.arrayContaining(['user', 'session', 'account']));
    expect(await columns(admin, 'public', 'user')).toEqual(['id', 'note']);
    await database.closePool();
  });

  it('is a no-op the second time, as on every restart of the app', async () => {
    const before = await snapshot();
    const { database, provision } = await load(postgres);

    expect(await provision()).toEqual({ created: [], added: [] });
    expect(await snapshot()).toEqual(before);
    await database.closePool();
  });
});
