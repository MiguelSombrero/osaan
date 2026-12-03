// @vitest-environment node
// What the server sends to the services: the signed-in user's own Keycloak
// access token as the bearer, renewed when it ran out, and nothing when
// sign-in is off. Real PostgreSQL and Valkey, a fake Keycloak, and a fake
// service that records what it is sent. Needs Docker.
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn, startAuthStack, type AuthStack } from '@/test/auth-harness';
import { USERS, type FakeUser } from '@/test/fake-keycloak';

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => request.headers }));

let stack: AuthStack;
let service: Server;
let serviceUrl: string;
let received: IncomingHttpHeaders[] = [];
let loaded: Awaited<ReturnType<AuthStack['load']>>;

const subjectOf = (header: string | undefined) =>
  JSON.parse(Buffer.from(header!.replace('Bearer ', '').split('.')[1], 'base64url').toString()).sub;

async function signedInAs(user: FakeUser) {
  const { jar } = await signIn(await loaded.getAuth(), stack.idp, user);
  request.headers = new Headers({ cookie: jar.header });
}

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  service = createServer((req, res) => {
    received.push(req.headers);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => service.once('listening', resolve));
  serviceUrl = `http://127.0.0.1:${(service.address() as { port: number }).port}`;
  stack = await startAuthStack();
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  service?.closeAllConnections();
  service?.close();
  vi.restoreAllMocks();
}, 60_000);

beforeEach(async () => {
  received = [];
  stack.idp.refreshMode = 'ok';
  loaded = await stack.load();
});

describe('fetchWithAuth with sign-in on', () => {
  it('sends the signed-in user\'s Keycloak access token as the bearer', async () => {
    const { fetchWithAuth } = await import('@/lib/server-api');
    await signedInAs(USERS.mikko);

    expect(await fetchWithAuth(serviceUrl, '/v1/subscriptions')).toEqual({ ok: true });

    expect(subjectOf(received[0].authorization)).toBe(USERS.mikko.sub);
    expect(received[0].authorization).toMatch(/^Bearer eyJ/);
  });

  it('sends each user\'s own token', async () => {
    const { fetchWithAuth } = await import('@/lib/server-api');

    await signedInAs(USERS.liisa);
    await fetchWithAuth(serviceUrl, '/v1/competences');
    await signedInAs(USERS.anna);
    await fetchWithAuth(serviceUrl, '/v1/competences');

    expect(received.map((headers) => subjectOf(headers.authorization))).toEqual([
      USERS.liisa.sub,
      USERS.anna.sub,
    ]);
  });

  it('sends a renewed token once the first has run out', async () => {
    const { fetchWithAuth } = await import('@/lib/server-api');
    await signedInAs(USERS.liisa);
    await fetchWithAuth(serviceUrl, '/v1/competences');
    await stack.admin.query(`UPDATE auth.account SET "accessTokenExpiresAt" = now() - interval '1 minute'`);

    await fetchWithAuth(serviceUrl, '/v1/competences');

    expect(stack.idp.refreshCalls).toBeGreaterThan(0);
    expect(received[1].authorization).not.toBe(received[0].authorization);
    expect(subjectOf(received[1].authorization)).toBe(USERS.liisa.sub);
  });

  it('calls no service without a session, and says sign-in is required', async () => {
    const { fetchWithAuth } = await import('@/lib/server-api');
    const { SignInRequiredError } = await import('@/lib/auth/errors');
    request.headers = new Headers();

    await expect(fetchWithAuth(serviceUrl, '/v1/competences')).rejects.toBeInstanceOf(SignInRequiredError);

    expect(received).toHaveLength(0);
  });
});

describe('fetchWithAuth with sign-in off', () => {
  it('sends no bearer, whatever cookies the request has', async () => {
    vi.resetModules();
    vi.stubEnv('KEYCLOAK_ENABLED', 'false');
    request.headers = new Headers({ cookie: 'better-auth.session_token=whatever.signature' });
    const { fetchWithAuth } = await import('@/lib/server-api');

    await fetchWithAuth(serviceUrl, '/v1/competences');

    expect(received[0].authorization).toBeUndefined();
    vi.unstubAllEnvs();
  });
});
