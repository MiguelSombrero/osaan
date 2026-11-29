// @vitest-environment node
import { encode } from 'next-auth/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken } from '@/lib/session';

const SECRET = 'a-test-secret-of-sufficient-length';
const jar = vi.hoisted(() => ({ current: [] as { name: string; value: string }[] }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => jar.current,
    get: (name: string) => jar.current.find((cookie) => cookie.name === name),
  }),
}));

// A local run with sign-in on and Redis off: the tokens live in the cookie
vi.mock('@/lib/config', () => ({
  isKeycloakEnabled: true,
  isRedisEnabled: false,
  config: {
    isDev: false,
    keycloak: { clientId: 'osaan-ui', clientSecret: 'secret', issuer: 'http://localhost:8080/realms/osaan' },
    nextAuth: { secret: 'a-test-secret-of-sufficient-length' },
  },
}));

describe('getAccessToken', () => {
  beforeEach(() => {
    jar.current = [];
  });

  it('reads the access token from the session cookie', async () => {
    const session = await encode({ token: { sub: 'liisa', accessToken: 'short' }, secret: SECRET });
    jar.current = [{ name: 'next-auth.session-token', value: session }];

    expect(await getAccessToken()).toBe('short');
  });

  // NextAuth splits a cookie too large for the browser, as Keycloak's tokens make it
  it('reads the access token from a session cookie split into chunks', async () => {
    const accessToken = 'a'.repeat(3000);
    const session = await encode({ token: { sub: 'liisa', accessToken }, secret: SECRET });
    expect(session.length).toBeGreaterThan(3933);
    jar.current = [
      { name: 'next-auth.session-token.1', value: session.slice(3933) },
      { name: 'next-auth.session-token.0', value: session.slice(0, 3933) },
    ];

    expect(await getAccessToken()).toBe(accessToken);
  });

  // The name NextAuth uses behind HTTPS, as in k3d
  it('reads the secure session cookie when NEXTAUTH_URL is HTTPS', async () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://osaan.local');
    const session = await encode({ token: { sub: 'liisa', accessToken: 'secure' }, secret: SECRET });
    jar.current = [{ name: '__Secure-next-auth.session-token', value: session }];

    expect(await getAccessToken()).toBe('secure');
    vi.unstubAllEnvs();
  });

  it('has no token without a session cookie', async () => {
    expect(await getAccessToken()).toBeNull();
  });
});
