// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

const pool = vi.hoisted(() => ({ configs: [] as Record<string, unknown>[] }));

vi.mock('pg', () => ({
  Pool: class {
    constructor(config: Record<string, unknown>) {
      pool.configs.push(config);
    }
    on() {
      return this;
    }
    async end() {}
  },
}));

async function poolConfig(env: Record<string, string>) {
  vi.resetModules();
  pool.configs.length = 0;
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const { getPool } = await import('@/lib/auth/database');
  getPool();
  return pool.configs[0];
}

describe('the PostgreSQL pool', () => {
  afterEach(() => vi.unstubAllEnvs());

  // k3d's PostgreSQL accepts TLS connections only, with a certificate from the cluster CA
  // that NODE_EXTRA_CA_CERTS adds to what Node trusts
  it('connects over TLS and verifies the server certificate when POSTGRES_SSL is true', async () => {
    const config = await poolConfig({ POSTGRES_SSL: 'true' });

    expect(config.ssl).toEqual({ rejectUnauthorized: true });
  });

  // Compose's PostgreSQL has no TLS
  it.each([[{}], [{ POSTGRES_SSL: 'false' }]])('connects without TLS by default: %j', async (env) => {
    const config = await poolConfig(env);

    expect(config.ssl).toBeUndefined();
  });

  it('keeps the schema, the bounds and the settings it was given', async () => {
    const config = await poolConfig({
      POSTGRESQL_HOST: 'db.example',
      POSTGRES_PORT: '5433',
      POSTGRES_DB: 'osaan-db',
      POSTGRES_USER: 'osaan-user',
    });

    expect(config).toMatchObject({
      host: 'db.example',
      port: 5433,
      database: 'osaan-db',
      user: 'osaan-user',
      options: '-c search_path=auth',
      connectionTimeoutMillis: 5000,
    });
  });
});
