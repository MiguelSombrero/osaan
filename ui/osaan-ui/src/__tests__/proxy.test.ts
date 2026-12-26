// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { AUTH_PROBLEMS } from '@/test/auth-problems';

type Handler = (request: NextRequest) => Promise<Response>;

/**
 * The route guard reads `KEYCLOAK_ENABLED` when its module loads, so each
 * test sets the environment first and imports a fresh copy.
 */
async function loadProxy(keycloakEnabled: boolean): Promise<Handler> {
  vi.resetModules();
  vi.stubEnv('KEYCLOAK_ENABLED', String(keycloakEnabled));
  const routeGuard = await import('../proxy');
  return routeGuard.proxy as Handler;
}

function signedOutRequest(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

function passesThrough(response: Response): boolean {
  return response.headers.get('x-middleware-next') === '1';
}

describe('route guard with Keycloak enabled', () => {
  let guard: Handler;

  beforeEach(async () => {
    guard = await loadProxy(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('redirects a signed-out page request to sign-in, keeping the callback URL', async () => {
    const response = await guard(signedOutRequest('/competences'));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get('location')!);
    expect(location.origin).toBe('http://localhost:3000');
    expect(location.pathname).toBe('/auth/signin');
    expect(location.searchParams.get('callbackUrl')).toBe('/competences');
  });

  it('keeps the query of the page asked for in the callback URL', async () => {
    const response = await guard(signedOutRequest('/manager?skill=Java'));

    const location = new URL(response.headers.get('location')!);
    expect(location.searchParams.get('callbackUrl')).toBe('/manager?skill=Java');
  });

  it('keeps the callback URL for a nested protected page', async () => {
    const response = await guard(signedOutRequest('/manager/search'));

    const location = new URL(response.headers.get('location')!);
    expect(location.searchParams.get('callbackUrl')).toBe('/manager/search');
  });

  it('answers a signed-out API request with a 401 problem', async () => {
    const response = await guard(signedOutRequest('/api/competences/me'));

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toEqual({
      ...AUTH_PROBLEMS[401],
      status: 401,
      detail: 'Authentication required',
    });
  });

  it.each([
    '/',
    '/api/health',
    '/api/auth/signin',
    '/api/auth/session',
    '/api/auth/callback/keycloak',
    '/api/auth/sign-in/social',
    '/api/auth/get-session',
    '/auth/signin',
    '/auth/error',
  ])('lets a signed-out request to the public route %s through', async (path) => {
    const response = await guard(signedOutRequest(path));

    expect(passesThrough(response)).toBe(true);
  });

  it('does not treat a lookalike path as public', async () => {
    const response = await guard(signedOutRequest('/api/healthcheck'));

    expect(response.status).toBe(401);
  });
});

describe('route guard with Keycloak disabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(['/competences', '/manager', '/api/competences/me'])(
    'lets a signed-out request to %s through',
    async (path) => {
      const guard = await loadProxy(false);

      const response = await guard(signedOutRequest(path));

      expect(passesThrough(response)).toBe(true);
    }
  );

  it.each([100_000, 100_001])('checks a declared length of %i before reading the body', async (size) => {
    const guard = await loadProxy(false);
    const request = new NextRequest('http://localhost/api/competences/me', {
      method: 'POST',
      headers: { 'Content-Length': String(size) },
    });
    const response = await guard(request);
    if (size === 100_000) {
      expect(passesThrough(response)).toBe(true);
    } else {
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ detail: 'Request body exceeds 100 kB' });
    }
  });

  it.each([100_000, 100_001])('counts %i bytes without a Content-Length header', async (size) => {
    const proxy = await loadProxy(false);
    const request = new NextRequest('http://localhost/api/competences/me', {
      method: 'POST',
      body: new Uint8Array(size),
    });
    const response = await proxy(request);
    expect(response.status).toBe(size === 100_000 ? 200 : 400);
  });
});
