// @vitest-environment node
// Sign-in, session and sign-out through Better Auth, against a real
// PostgreSQL and Valkey on Compose's images and a fake Keycloak. Needs Docker.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTH_SECRET, BASE_URL, CookieJar, signIn, startAuthStack, type AuthStack } from '@/test/auth-harness';
import { USERS } from '@/test/fake-keycloak';

let stack: AuthStack;
let loaded: Awaited<ReturnType<AuthStack['load']>>;
let auth: Awaited<ReturnType<typeof loaded.getAuth>>;

const getSession = async (jar: CookieJar) => {
  const response = await auth.handler(
    new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie: jar.header } })
  );
  return { status: response.status, text: await response.text() };
};

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  stack = await startAuthStack();
  loaded = await stack.load();
  auth = await loaded.getAuth();
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  vi.restoreAllMocks();
}, 60_000);

describe('Keycloak callback', () => {
  it('sends the browser to Keycloak with the app callback, PKCE and a nonce', async () => {
    const { authorizeUrl } = await signIn(auth, stack.idp, USERS.liisa);

    const url = new URL(authorizeUrl);
    expect(url.origin + url.pathname).toBe(`${stack.idp.issuer}/protocol/openid-connect/auth`);
    expect(url.searchParams.get('client_id')).toBe('osaan-ui');
    // The path the realm's redirect URIs already allow: unchanged from NextAuth
    expect(url.searchParams.get('redirect_uri')).toBe(`${BASE_URL}/api/auth/callback/keycloak`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('nonce')).toBeTruthy();
    expect(url.searchParams.get('scope')).toContain('openid');
  });

  it('signs the user in, lands on the page asked for and sets a session cookie', async () => {
    const { callback, jar } = await signIn(auth, stack.idp, USERS.liisa);

    expect(callback.status).toBe(302);
    expect(new URL(callback.headers.get('location')!, BASE_URL).pathname).toBe('/competences');
    const sessionCookie = callback.headers.getSetCookie().find((c) => c.includes('session_token'))!;
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(sessionCookie).toMatch(/SameSite=Lax/i);
    expect(jar.names().some((name) => name.endsWith('session_token'))).toBe(true);
  });

  it('keeps the session in Valkey, not in PostgreSQL', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);
    const token = decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);

    expect(await stack.inspector!.exists(`auth:${token}`)).toBe(1);
    const ttl = await stack.inspector!.ttl(`auth:${token}`);
    expect(ttl).toBeGreaterThan(24 * 60 * 60 - 60);
    // With Valkey there is no session table to write to at all
    const table = await stack.admin.query(`SELECT to_regclass('auth.session') AS name`);
    expect(table.rows[0].name).toBeNull();
  });

  it('maps the realm roles of a manager and of a plain user', async () => {
    const manager = await signIn(auth, stack.idp, USERS.mikko);
    const user = await signIn(auth, stack.idp, USERS.liisa);

    const asManager = JSON.parse((await getSession(manager.jar)).text);
    const asUser = JSON.parse((await getSession(user.jar)).text);

    expect(asManager.user).toMatchObject({ name: 'Mikko Virtanen', email: 'mikko@example.com' });
    expect(asManager.session.roles).toEqual(expect.arrayContaining(['MANAGER', 'USER']));
    expect(asUser.session.roles).toEqual(expect.arrayContaining(['USER']));
    expect(asUser.session.roles).not.toContain('MANAGER');
  });

  it('takes the roles Keycloak gives at each sign-in, not the ones of the first', async () => {
    const promoted = { ...USERS.liisa, roles: ['MANAGER', 'USER'] };

    const { jar } = await signIn(auth, stack.idp, promoted);

    expect(JSON.parse((await getSession(jar)).text).session.roles).toContain('MANAGER');
  });

  it('cannot be given roles by a request', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);

    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/update-user`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: jar.header, 'content-type': 'application/json' },
        body: JSON.stringify({ roles: ['MANAGER'], name: 'Liisa' }),
      })
    );
    await response.text();

    expect(JSON.parse((await getSession(jar)).text).session.roles).not.toContain('MANAGER');
  });

  it('keeps the Keycloak tokens in PostgreSQL, encrypted, and out of every browser response', async () => {
    const { jar, callback } = await signIn(auth, stack.idp, USERS.anna);

    const { rows } = await stack.admin.query(
      `SELECT "accessToken", "refreshToken", "idToken", "providerId", "accountId" FROM auth.account a
       JOIN auth."user" u ON u.id = a."userId" WHERE u.email = $1`,
      [USERS.anna.email]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].providerId).toBe('keycloak');
    expect(rows[0].accountId).toBe(USERS.anna.sub);
    // Not a JWT, and not the refresh token's plain form
    expect(rows[0].accessToken).not.toMatch(/^eyJ/);
    expect(rows[0].refreshToken).not.toMatch(/^refresh-/);

    // Everything the browser is given: the callback, the session, the account list
    const accounts = await auth.handler(
      new Request(`${BASE_URL}/api/auth/list-accounts`, { headers: { cookie: jar.header } })
    );
    const seen = [
      callback.headers.get('location') ?? '',
      ...callback.headers.getSetCookie(),
      (await getSession(jar)).text,
      await accounts.text(),
    ].join('\n');
    expect(seen).not.toMatch(/eyJ/);
    expect(seen).not.toMatch(/refresh-\d/);
    expect(seen).not.toContain('access_token');
    expect(seen).not.toContain('idToken');
    expect(seen).not.toContain('refreshToken');
    void AUTH_SECRET;
  });

  it('sends a sign-in that Keycloak refused to the app error page', async () => {
    const start = await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE_URL },
        body: JSON.stringify({ provider: 'keycloak', callbackURL: '/competences' }),
      })
    );
    const jar = new CookieJar();
    jar.absorb(start);
    const state = new URL(((await start.json()) as { url: string }).url).searchParams.get('state');

    const callback = await auth.handler(
      new Request(`${BASE_URL}/api/auth/callback/keycloak?error=access_denied&state=${state}`, {
        headers: { cookie: jar.header },
      })
    );

    expect(callback.status).toBe(302);
    const location = new URL(callback.headers.get('location')!, BASE_URL);
    expect(location.pathname).toBe('/auth/error');
    expect(location.searchParams.get('error')).toBe('access_denied');
  });

  it('rejects a callback whose state the browser did not start', async () => {
    const callback = await auth.handler(
      new Request(`${BASE_URL}/api/auth/callback/keycloak?code=forged&state=forged`)
    );

    expect(callback.status).toBe(302);
    expect(new URL(callback.headers.get('location')!, BASE_URL).pathname).toBe('/auth/error');
  });
});

describe('sign-out', () => {
  it('ends the app session, drops it from Valkey and returns the Keycloak logout URL', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.mikko);
    const token = decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);
    expect(await stack.inspector!.exists(`auth:${token}`)).toBe(1);

    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: jar.header, 'content-type': 'application/json' },
        body: '{}',
      })
    );
    jar.absorb(response);
    const body = (await response.json()) as { url?: string };

    expect(await stack.inspector!.exists(`auth:${token}`)).toBe(0);
    expect(jar.names().some((name) => name.endsWith('session_token'))).toBe(false);
    // Keycloak's own session ends too: the browser follows this URL
    const logout = new URL(body.url!);
    expect(logout.origin + logout.pathname).toBe(`${stack.idp.issuer}/protocol/openid-connect/logout`);
    expect(logout.searchParams.get('id_token_hint')).toMatch(/^eyJ/);
    expect(logout.searchParams.get('post_logout_redirect_uri')).toBe(`${BASE_URL}/`);
    expect(logout.searchParams.get('client_id')).toBe('osaan-ui');
  });

  it('treats the old session cookie as signed out afterwards', async () => {
    const { jar } = await signIn(auth, stack.idp, USERS.liisa);
    const stale = jar.header;
    await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: stale, 'content-type': 'application/json' },
        body: '{}',
      })
    );

    const afterwards = new CookieJar();
    for (const pair of stale.split('; ')) {
      const [name, ...value] = pair.split('=');
      afterwards.set(name, value.join('='));
    }
    expect((await getSession(afterwards)).text).toBe('null');
  });
});

// Better Auth limits sign-in requests per address, in production only: three
// every ten seconds. Behind the ingress every user has the same address, and
// the e2e run too, so the limit made sign-ins fail at random in k3d. Keycloak
// checks the credentials and has its own brute-force protection.
describe('rate limiting', () => {
  it('is off whatever NODE_ENV says, because Better Auth turns it on in production', async () => {
    // Better Auth reads NODE_ENV once, when it first loads, so the default cannot
    // be flipped here; what the app must do is name the setting
    const { createAuthOptions } = await import('@/lib/auth/options');
    const { getPool } = await import('@/lib/auth/database');

    expect(createAuthOptions(getPool()).rateLimit).toEqual({ enabled: false });
  });
});
