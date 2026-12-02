// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { encode } from 'next-auth/jwt';

const SECRET = 'test-secret-for-proxy-tests';

type Handler = (request: NextRequest) => Promise<Response>;

/**
 * The route guard reads `KEYCLOAK_ENABLED` when its module loads, so each
 * test sets the environment first and imports a fresh copy.
 */
async function loadProxy(keycloakEnabled: boolean): Promise<Handler> {
  vi.resetModules();
  vi.stubEnv('KEYCLOAK_ENABLED', String(keycloakEnabled));
  vi.stubEnv('NEXTAUTH_SECRET', SECRET);
  const routeGuard = await import('../middleware');
  return routeGuard.middleware as Handler;
}

async function signedInRequest(path: string): Promise<NextRequest> {
  const token = await encode({ token: { sub: 'u1' }, secret: SECRET });
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: { cookie: `next-auth.session-token=${token}` },
  });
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
    expect(location.pathname).toBe('/api/auth/signin');
    expect(location.searchParams.get('callbackUrl')).toBe('/competences');
  });

  it('keeps the callback URL for a nested protected page', async () => {
    const response = await guard(signedOutRequest('/manager/search'));

    const location = new URL(response.headers.get('location')!);
    expect(location.searchParams.get('callbackUrl')).toBe('/manager/search');
  });

  it('answers a signed-out API request with 401 and a JSON body', async () => {
    const response = await guard(signedOutRequest('/api/competences/me'));

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  });

  it('lets a signed-in page request through', async () => {
    const response = await guard(await signedInRequest('/competences'));

    expect(passesThrough(response)).toBe(true);
  });

  it('lets a signed-in API request through', async () => {
    const response = await guard(await signedInRequest('/api/subscriptions'));

    expect(passesThrough(response)).toBe(true);
  });

  it('rejects a session cookie signed with another secret', async () => {
    const token = await encode({ token: { sub: 'u1' }, secret: 'another-secret' });
    const request = new NextRequest('http://localhost:3000/api/subscriptions', {
      headers: { cookie: `next-auth.session-token=${token}` },
    });

    const response = await guard(request);

    expect(response.status).toBe(401);
  });

  it.each([
    '/',
    '/api/health',
    '/api/auth/signin',
    '/api/auth/session',
    '/api/auth/callback/keycloak',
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

  it.each(['/competences', '/subscriptions', '/api/competences/me'])(
    'lets a signed-out request to %s through',
    async (path) => {
      const guard = await loadProxy(false);

      const response = await guard(signedOutRequest(path));

      expect(passesThrough(response)).toBe(true);
    }
  );
});
