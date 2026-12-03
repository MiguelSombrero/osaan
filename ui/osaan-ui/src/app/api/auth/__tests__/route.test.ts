// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

// The route reads KEYCLOAK_ENABLED when its module loads
async function loadRoute(keycloakEnabled: boolean) {
  vi.resetModules();
  vi.stubEnv('KEYCLOAK_ENABLED', String(keycloakEnabled));
  return import('../[...all]/route');
}

const get = (path: string, method = 'GET') =>
  new Request(`http://localhost:3000/api/auth/${path}`, { method });

// A local run with sign-in off: no database, no Keycloak, nobody signed in
describe('/api/auth with sign-in disabled', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reports no session, which the client reads as signed out', async () => {
    const { GET } = await loadRoute(false);

    const response = await GET(get('get-session'));

    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  });

  it.each([
    ['sign-in/social', 'POST'],
    ['callback/keycloak?code=x&state=y', 'GET'],
    ['sign-out', 'POST'],
  ])('offers nothing else: %s', async (path, method) => {
    const route = await loadRoute(false);

    const response = await (method === 'POST' ? route.POST : route.GET)(get(path, method));

    expect(response.status).toBe(404);
  });
});

describe('/api/auth when the auth service cannot start', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('answers a retryable 503 rather than failing the request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Nothing listens on this port, so the schema cannot be provisioned
    vi.stubEnv('POSTGRES_PORT', '1');
    vi.stubEnv('BETTER_AUTH_SECRET', 'a-test-secret-of-sufficient-length-for-auth');
    const { GET } = await loadRoute(true);

    const response = await GET(get('get-session'));

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
  });
});
