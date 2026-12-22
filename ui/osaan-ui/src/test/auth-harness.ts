import { createClient } from 'redis';
import { Pool } from 'pg';
import { vi } from 'vitest';
import { FakeKeycloak, type FakeUser } from './fake-keycloak';
import { postgresEnv, startPostgres, type StartedPostgres } from './postgres';
import { startValkey } from './valkey';

export const BASE_URL = 'http://localhost:3000';
export const AUTH_SECRET = 'a-test-secret-of-sufficient-length-for-auth';

let clients = 0;

/**
 * A client address no other call has used, in the range reserved for
 * benchmarking. Better Auth counts sign-in requests per address, so tests that
 * sign in again and again must not share one.
 */
export function newClientAddress(): string {
  clients += 1;
  return `198.18.${Math.floor(clients / 256) % 256}.${clients % 256}`;
}

/** The cookies a browser would keep between requests */
export class CookieJar {
  private cookies = new Map<string, string>();

  absorb(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      const expired = attributes.some((a) => /^\s*max-age=0/i.test(a)) || value === '';
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  get header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  names(): string[] {
    return [...this.cookies.keys()];
  }

  set(name: string, value: string): void {
    this.cookies.set(name, value);
  }
}

export interface AuthStack {
  idp: FakeKeycloak;
  postgres: StartedPostgres;
  admin: Pool;
  valkey?: Awaited<ReturnType<typeof startValkey>>;
  inspector?: ReturnType<typeof createClient>;
  /** Fresh copies of the modules, reading the stack's settings */
  load(extraEnv?: Record<string, string>): Promise<LoadedAuth>;
  stop(): Promise<void>;
}

export type LoadedAuth = typeof import('@/lib/auth') & { redis: typeof import('@/lib/redis') };

/**
 * Real PostgreSQL and (optionally) Valkey on Compose's images, with a fake
 * Keycloak: what the sign-in, session and token code run against.
 */
export async function startAuthStack(options: { valkey: boolean } = { valkey: true }): Promise<AuthStack> {
  const idp = new FakeKeycloak();
  await idp.start();
  const postgres = await startPostgres();
  const valkey = options.valkey ? await startValkey() : undefined;
  const env = postgresEnv(postgres);
  const admin = new Pool({
    host: postgres.host,
    port: postgres.port,
    database: env.POSTGRES_DB,
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
  });
  let inspector: ReturnType<typeof createClient> | undefined;
  if (valkey) {
    inspector = createClient({ socket: { host: valkey.host, port: valkey.port } });
    // A test may stop Valkey; the inspector then loses its connection, which is no failure
    inspector.on('error', () => {});
    await inspector.connect();
  }
  const closers: Array<() => Promise<unknown>> = [];

  async function load(extraEnv: Record<string, string> = {}): Promise<LoadedAuth> {
    vi.resetModules();
    const settings: Record<string, string> = {
      KEYCLOAK_ENABLED: 'true',
      KEYCLOAK_ISSUER: idp.issuer,
      KEYCLOAK_CLIENT_ID: 'osaan-ui',
      KEYCLOAK_CLIENT_SECRET: 'client-secret',
      BETTER_AUTH_SECRET: AUTH_SECRET,
      BETTER_AUTH_URL: BASE_URL,
      REDIS_ENABLED: valkey ? 'true' : 'false',
      ...(valkey ? { REDIS_HOST: valkey.host, REDIS_PORT: String(valkey.port) } : {}),
      ...env,
      ...extraEnv,
    };
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);

    const index = await import('@/lib/auth');
    const redis = await import('@/lib/redis');
    closers.push(() => index.resetAuth(), () => redis.closeRedisClient());
    return { ...index, redis };
  }

  return {
    idp,
    postgres,
    admin,
    valkey,
    inspector,
    load,
    async stop() {
      for (const close of closers.reverse()) await close().catch(() => {});
      inspector?.destroy();
      await admin.end().catch(() => {});
      await postgres.container.stop();
      await valkey?.container.stop().catch(() => {});
      await idp.stop();
      vi.unstubAllEnvs();
    },
  };
}

/** Makes every session's access token in Valkey one that has run out */
export async function expireAccessTokens(stack: AuthStack): Promise<void> {
  for (const key of await stack.inspector!.keys('auth:verification:session-tokens:*')) {
    const record = JSON.parse((await stack.inspector!.get(key))!);
    const tokens = { ...JSON.parse(record.value), accessTokenExpiresAt: new Date(0) };
    await stack.inspector!.set(key, JSON.stringify({ ...record, value: JSON.stringify(tokens) }), { KEEPTTL: true });
  }
}

/** The browser's side of a sign-in: start, "sign in at Keycloak", come back with the code */
export async function signIn(
  auth: { handler: (request: Request) => Promise<Response> },
  idp: FakeKeycloak,
  user: FakeUser,
  jar = new CookieJar(),
  client = newClientAddress()
): Promise<{ jar: CookieJar; start: Response; callback: Response; authorizeUrl: string }> {
  const start = await auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: BASE_URL, 'x-forwarded-for': client },
      body: JSON.stringify({ provider: 'keycloak', callbackURL: '/competences' }),
    })
  );
  jar.absorb(start);
  const { url: authorizeUrl } = (await start.clone().json()) as { url: string };
  const state = new URL(authorizeUrl).searchParams.get('state')!;
  const code = idp.issueCode(user, authorizeUrl);

  const callback = await auth.handler(
    new Request(`${BASE_URL}/api/auth/callback/keycloak?code=${code}&state=${state}`, {
      headers: { cookie: jar.header },
    })
  );
  jar.absorb(callback);
  return { jar, start, callback, authorizeUrl };
}
