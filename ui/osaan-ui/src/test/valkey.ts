import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { server } from './mocks/server';

// The image Docker Compose and k3d run, so the tests follow its upgrades
const compose = readFileSync(
  new URL('../../../../docker-compose.yaml', import.meta.url),
  'utf8'
);
export const VALKEY_IMAGE = compose.match(/image:\s*(valkey\/valkey:\S+)/)![1];

/** A free host port, so a restarted container keeps the address the client uses */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** `acl` is passed to valkey-server: `--user <name> <rule>...`, once per user */
export async function startValkey(acl: string[] = []): Promise<{
  container: StartedTestContainer;
  host: string;
  port: number;
}> {
  // MSW would answer the Docker API calls, which reach the socket over HTTP, with an error
  server.close();
  const port = await freePort();
  const container = await new GenericContainer(VALKEY_IMAGE)
    .withExposedPorts({ container: 6379, host: port })
    .withCommand(['valkey-server', ...acl])
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start();
  return { container, host: container.getHost(), port };
}

/** Points the Redis settings at a Valkey and loads fresh copies of the modules */
export async function loadWithRedis(env: Record<string, string>) {
  const { vi } = await import('vitest');
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return {
    redis: await import('@/lib/redis'),
    storage: (await import('@/lib/auth/secondary-storage')).valkeySecondaryStorage,
  };
}
