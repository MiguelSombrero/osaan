// @vitest-environment node
// The route guard with real sessions: a signed-in browser, one whose session
// has ended, and Valkey going away. Real PostgreSQL and Valkey, a fake
// Keycloak. Needs Docker.
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BASE_URL, CookieJar, signIn, startAuthStack, type AuthStack } from '@/test/auth-harness';
import { USERS } from '@/test/fake-keycloak';

type Guard = (request: NextRequest) => Promise<Response>;

let stack: AuthStack;
let guard: Guard;
let auth: Awaited<ReturnType<Awaited<ReturnType<AuthStack['load']>>['getAuth']>>;

const request = (path: string, cookie = '') =>
  new NextRequest(`${BASE_URL}${path}`, { headers: cookie ? { cookie } : {} });
const passes = (response: Response) => response.headers.get('x-middleware-next') === '1';
const sessionToken = (jar: CookieJar) => decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  stack = await startAuthStack();
  const loaded = await stack.load();
  auth = await loaded.getAuth();
  guard = (await import('../proxy')).proxy as Guard;
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  vi.restoreAllMocks();
}, 60_000);

describe('a signed-in browser', () => {
  it('reaches protected pages and APIs', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);

    expect(passes(await guard(request('/competences', jar.header)))).toBe(true);
    expect(passes(await guard(request('/api/subscriptions', jar.header)))).toBe(true);
  });

  it('is sent to sign in once its session has ended', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);
    await stack.inspector!.del(`auth:${sessionToken(jar)}`);

    const page = await guard(request('/competences', jar.header));
    const api = await guard(request('/api/subscriptions', jar.header));

    expect(page.status).toBe(307);
    expect(new URL(page.headers.get('location')!).pathname).toBe('/auth/signin');
    expect(api.status).toBe(401);
    expect(await api.json()).toEqual({ error: 'Unauthorized', message: 'Authentication required' });
  });

  it('is signed out with a session cookie nothing signed', async () => {
    const forged = 'better-auth.session_token=abc123.' + 'x'.repeat(44);

    const api = await guard(request('/api/subscriptions', forged));

    expect(api.status).toBe(401);
  });
});

describe('Valkey going away', () => {
  it('answers within a bound, as signed out, instead of hanging', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);
    await stack.valkey!.container.stop({ timeout: 1, remove: false });

    const started = Date.now();
    const api = await guard(request('/api/subscriptions', jar.header));

    expect(Date.now() - started).toBeLessThan(5000);
    expect(api.status).toBe(401);
  }, 30_000);
});
