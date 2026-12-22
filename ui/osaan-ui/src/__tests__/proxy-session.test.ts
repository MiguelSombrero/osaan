// @vitest-environment node
// The route guard and a route handler behind it with real sessions: a signed-in
// browser, one whose session has ended, and Valkey going away. Real PostgreSQL
// and Valkey, a fake Keycloak and a stand-in service. Needs Docker.
import { createServer, type Server } from 'node:http';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BASE_URL, CookieJar, signIn, startAuthStack, type AuthStack } from '@/test/auth-harness';
import { AUTH_PROBLEMS } from '@/test/auth-problems';
import { USERS } from '@/test/fake-keycloak';

type Guard = (request: NextRequest) => Promise<Response>;

let stack: AuthStack;
let guard: Guard;
let subscriptions: Guard;
let service: Server;
let auth: Awaited<ReturnType<Awaited<ReturnType<AuthStack['load']>>['getAuth']>>;

const request = (path: string, cookie = '') =>
  new NextRequest(`${BASE_URL}${path}`, { headers: cookie ? { cookie } : {} });
const passes = (response: Response) => response.headers.get('x-middleware-next') === '1';
const sessionToken = (jar: CookieJar) => decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);
const rewrittenTo = (response: Response) => new URL(response.headers.get('x-middleware-rewrite')!).pathname;

/** An API call as Next runs it: the route guard first, then the handler it lets through */
async function callApi(cookie: string): Promise<Response> {
  const call = request('/api/subscriptions', cookie);
  const guarded = await guard(call);
  return passes(guarded) ? subscriptions(call) : guarded;
}

async function expectProblem(response: Response, status: 401 | 503) {
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ ...AUTH_PROBLEMS[status], status });
}

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  stack = await startAuthStack();
  service = createServer((_request, response) => response.end('[]')).listen(0, '127.0.0.1');
  await new Promise((resolve) => service.once('listening', resolve));
  const { port } = service.address() as { port: number };
  const loaded = await stack.load({ COMPETENCE_MATCHING_API_URL: `http://127.0.0.1:${port}` });
  auth = await loaded.getAuth();
  guard = (await import('../proxy')).proxy as Guard;
  subscriptions = (await import('../app/api/subscriptions/route')).GET as Guard;
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  service?.close();
  vi.restoreAllMocks();
}, 60_000);

describe('a signed-in browser', () => {
  it('reaches protected pages and APIs', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);

    expect(passes(await guard(request('/competences', jar.header)))).toBe(true);
    expect((await callApi(jar.header)).status).toBe(200);
  });

  it('has its session and its tokens read once for an API call', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);
    const { valkeySecondaryStorage } = await import('../lib/auth/secondary-storage');
    const reads = vi.spyOn(valkeySecondaryStorage, 'get');
    const findTokens = vi.spyOn((await auth.$context).internalAdapter, 'findVerificationValue');

    expect((await callApi(jar.header)).status).toBe(200);

    expect(reads.mock.calls.filter(([key]) => key === sessionToken(jar))).toHaveLength(1);
    expect(findTokens).toHaveBeenCalledTimes(1);
    reads.mockRestore();
    findTokens.mockRestore();
  });

  it('is sent to sign in once its session has ended', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);
    await stack.inspector!.del(`auth:${sessionToken(jar)}`);

    const page = await guard(request('/competences', jar.header));

    expect(page.status).toBe(307);
    expect(new URL(page.headers.get('location')!).pathname).toBe('/auth/signin');
    await expectProblem(await callApi(jar.header), 401);
  });

  it('is signed out with a session cookie nothing signed', async () => {
    const forged = 'better-auth.session_token=abc123.' + 'x'.repeat(44);

    await expectProblem(await callApi(forged), 401);
  });
});

describe('Valkey not answering', () => {
  it('is a 503 within a bound, and the session is still there afterwards', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);
    await stack.inspector!.sendCommand(['CLIENT', 'PAUSE', '4000', 'ALL']);

    const started = Date.now();
    await expectProblem(await callApi(jar.header), 503);
    expect(Date.now() - started).toBeLessThan(5000);

    await stack.inspector!.sendCommand(['CLIENT', 'UNPAUSE']);
    expect((await callApi(jar.header)).status).toBe(200);
  }, 30_000);

  it('signs nobody out while it is stopped: a 503, an unavailable page and the cookie kept', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);
    await stack.valkey!.container.stop({ timeout: 1, remove: false });

    const started = Date.now();
    await expectProblem(await callApi(jar.header), 503);
    expect(Date.now() - started).toBeLessThan(5000);

    expect(rewrittenTo(await guard(request('/competences', jar.header)))).toBe('/auth/unavailable');

    // What the browser's own session check gets: a failure, not "signed out"
    const session = await auth.handler(
      new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie: jar.header } })
    );
    expect(session.status).toBeGreaterThanOrEqual(500);
    expect(session.headers.getSetCookie().filter((line) => line.includes('session_token='))).toEqual([]);
  }, 30_000);
});
