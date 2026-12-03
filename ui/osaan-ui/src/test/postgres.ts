import { readFileSync } from 'node:fs';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { server } from './mocks/server';

// The image Docker Compose runs (k3d's operator image is the same PostgreSQL
// major and minor), so the tests follow its upgrades
const compose = readFileSync(
  new URL('../../../../docker-compose.yaml', import.meta.url),
  'utf8'
);
export const POSTGRES_IMAGE = compose.match(/image:\s*(postgres:\S+)/)![1];

export const POSTGRES_PASSWORD = 'osaan_test';

export interface StartedPostgres {
  container: StartedTestContainer;
  host: string;
  port: number;
}

export async function startPostgres(): Promise<StartedPostgres> {
  // MSW would answer the Docker API calls, which reach the socket over HTTP, with an error
  server.close();
  const container = await new GenericContainer(POSTGRES_IMAGE)
    .withEnvironment({ POSTGRES_PASSWORD })
    .withExposedPorts(5432)
    // The image starts a temporary server to initialise, then restarts: wait for the second
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .start();
  return { container, host: container.getHost(), port: container.getMappedPort(5432) };
}

/** The settings the app reads, pointing at a started PostgreSQL */
export function postgresEnv(postgres: StartedPostgres): Record<string, string> {
  return {
    POSTGRESQL_HOST: postgres.host,
    POSTGRES_PORT: String(postgres.port),
    POSTGRES_DB: 'postgres',
    POSTGRES_USER: 'postgres',
    POSTGRES_PASSWORD,
  };
}
