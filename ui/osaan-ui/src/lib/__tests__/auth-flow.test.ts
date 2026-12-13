// @vitest-environment node
// Sign-in, session and sign-out through Better Auth, against a real
// PostgreSQL and Valkey on Compose's images and a fake Keycloak. Needs Docker.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AUTH_SECRET,
  BASE_URL,
  CookieJar,
  newClientAddress,
  signIn,
  startAuthStack,
  type AuthStack,
} from '@/test/auth-harness';
import { USERS } from '@/test/fake-keycloak';

/** A Keycloak token or the name of a field that holds one */
const TOKEN = /eyJ|refresh-\d|access_token|accessToken|idToken|refreshToken/;

let stack: AuthStack;
let loaded: Awaited<ReturnType<AuthStack['load']>>;
let auth: Awaited<ReturnType<typeof loaded.getAuth>>;
let managerAccess: typeof import('@/app/api/auth/manager/route').GET;

const getSession = async (jar: CookieJar) => {
  const response = await auth.handler(
    new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie: jar.header } })
  );
  return { status: response.status, text: await response.text() };
};

async function isManager(jar: CookieJar): Promise<boolean> {
  const response = await managerAccess(
    new Request(`${BASE_URL}/api/auth/manager`, { headers: { cookie: jar.header } })
  );
  expect(response.status).toBe(200);
  return (await response.json()).isManager;
}

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  stack = await startAuthStack();
  loaded = await stack.load();
  auth = await loaded.getAuth();
  managerAccess = (await import('@/app/api/auth/manager/route')).GET;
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

  it.each([
    [USERS.anna, true],
    [USERS.mikko, true],
    [USERS.liisa, false],
  ])('reports manager access for the current token of $0.username', async (user, canManage) => {
    const { jar } = await signIn(auth, stack.idp, user);

    expect(await isManager(jar)).toBe(canManage);
  });

  it('uses the roles renewed by Keycloak within the same session', async () => {
    const user = { ...USERS.liisa, roles: ['MANAGER', 'USER'] };
    const { jar } = await signIn(auth, stack.idp, user);
    expect(await isManager(jar)).toBe(true);

    user.roles = ['USER'];
    await stack.admin.query(
      'UPDATE auth.account SET "accessTokenExpiresAt" = to_timestamp(0) WHERE "accountId" = $1',
      [user.sub]
    );

    expect(await isManager(jar)).toBe(false);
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

    expect(await isManager(jar)).toBe(false);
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

    // Everything the browser is given by signing in: the callback and the session
    const seen = [
      callback.headers.get('location') ?? '',
      ...callback.headers.getSetCookie(),
      (await getSession(jar)).text,
    ].join('\n');
    expect(seen).not.toMatch(TOKEN);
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

  it("asks Keycloak to end this session, not the one the user signed in to last", async () => {
    const first = await signIn(auth, stack.idp, USERS.liisa);
    await signIn(auth, stack.idp, USERS.liisa);

    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: first.jar.header, 'content-type': 'application/json' },
        body: '{}',
      })
    );
    const { url } = (await response.json()) as { url: string };

    // The ID token's nonce is the one this session's sign-in started with
    const hint = new URL(url).searchParams.get('id_token_hint')!;
    const claims = JSON.parse(Buffer.from(hint.split('.')[1], 'base64url').toString());
    expect(claims.nonce).toBe(new URL(first.authorizeUrl).searchParams.get('nonce'));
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

// The route is what an HTTP request reaches; the handler under it serves far more
describe('/api/auth route', () => {
  let route: typeof import('@/app/api/auth/[...all]/route');
  const browser = {
    handler: (request: Request) => (request.method === 'POST' ? route.POST : route.GET)(request),
  };

  const call = (jar: CookieJar, path: string, body?: object) =>
    browser.handler(
      new Request(`${BASE_URL}/api/auth/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { origin: BASE_URL, cookie: jar.header, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      })
    );

  beforeAll(async () => {
    await stack.load();
    route = await import('@/app/api/auth/[...all]/route');
  }, 60_000);

  it('serves sign-in, the callback, the session and sign-out', async () => {
    const { jar, callback } = await signIn(browser, stack.idp, USERS.anna);
    expect(callback.status).toBe(302);
    expect(new URL(callback.headers.get('location')!, BASE_URL).pathname).toBe('/competences');

    const session = await call(jar, 'get-session');
    expect(session.status).toBe(200);
    expect((await session.json()).user.email).toBe(USERS.anna.email);

    const signOut = await call(jar, 'sign-out', {});
    expect(signOut.status).toBe(200);
    expect((await signOut.json()).url).toContain('/protocol/openid-connect/logout');
    expect(await (await call(jar, 'get-session')).text()).toBe('null');
  });

  it.each([
    ['get-access-token', 'POST'],
    ['refresh-token', 'POST'],
    ['account-info', 'GET'],
    ['list-accounts', 'GET'],
    // Closed because it is not listed, as an endpoint a later version adds would be
    ['ok', 'GET'],
  ])('answers a signed-in request for %s with 404 and no token', async (endpoint, method) => {
    const { jar } = await signIn(browser, stack.idp, USERS.anna);
    // Better Auth picks the account by its id, so a request with the right one would get the tokens
    const { rows } = await stack.admin.query('SELECT id FROM auth.account WHERE "accountId" = $1', [USERS.anna.sub]);
    const accountId: string = rows[0].id;

    const response = await (method === 'POST'
      ? call(jar, endpoint, { accountId })
      : call(jar, `${endpoint}?accountId=${accountId}`));
    const seen = await response.text();

    expect(seen).not.toMatch(TOKEN);
    expect(response.status).toBe(404);
  });
});

// In k3d the app calls Keycloak at its in-cluster Service, while tokens keep the
// issuer browsers see. The public host here resolves to nothing, so any call the
// server made to it would fail the sign-in or the renewal.
describe('Keycloak behind a back channel', () => {
  const PUBLIC = 'https://keycloak.public.invalid/realms/osaan';

  afterAll(() => {
    stack.idp.publicIssuer = undefined;
  });

  it('signs in and renews through the back channel, and keeps the public issuer', async () => {
    stack.idp.publicIssuer = PUBLIC;
    const backChannel = await stack.load({
      KEYCLOAK_ISSUER: PUBLIC,
      KEYCLOAK_BACKCHANNEL_URL: stack.idp.backchannelUrl,
    });
    const instance = await backChannel.getAuth();
    const { getAccessToken } = await import('@/lib/auth/tokens');

    const { jar, callback, authorizeUrl } = await signIn(instance, stack.idp, USERS.liisa);
    expect(authorizeUrl.startsWith(`${PUBLIC}/protocol/openid-connect/auth?`)).toBe(true);
    expect(new URL(callback.headers.get('location')!, BASE_URL).pathname).toBe('/competences');

    await stack.admin.query(
      'UPDATE auth.account SET "accessTokenExpiresAt" = to_timestamp(0) WHERE "accountId" = $1',
      [USERS.liisa.sub]
    );
    const refreshes = stack.idp.refreshCalls;
    const token = await getAccessToken(new Headers({ cookie: jar.header }));
    expect(stack.idp.refreshCalls).toBe(refreshes + 1);
    expect(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).iss).toBe(PUBLIC);
  });
});

// Behind the Istio gateway the client address is the one the gateway appended to X-Forwarded-For,
// so a client cannot get a fresh count by making up an address.
describe('rate limiting', () => {
  const MESH = '10.42.0.0/16';
  const meshHop = '10.42.3.4';

  const startSignIn = (instance: typeof auth, forwardedFor: string) =>
    instance.handler(
      new Request(`${BASE_URL}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE_URL, 'x-forwarded-for': forwardedFor },
        body: JSON.stringify({ provider: 'keycloak', callbackURL: '/competences' }),
      })
    );

  const statuses = async (instance: typeof auth, forwardedFor: string[]) => {
    const found: number[] = [];
    for (const value of forwardedFor) found.push((await startSignIn(instance, value)).status);
    return found;
  };

  it('allows three sign-ins in ten seconds from one address and refuses the fourth', async () => {
    const client = newClientAddress();

    expect(await statuses(auth, [client, client, client, client])).toEqual([200, 200, 200, 429]);
  });

  it('counts each client address on its own', async () => {
    const [first, second] = [newClientAddress(), newClientAddress()];

    expect(await statuses(auth, [first, first, first, first, second])).toEqual([200, 200, 200, 429, 200]);
  });

  describe('behind the mesh', () => {
    let behind: typeof auth;

    beforeAll(async () => {
      behind = await (await stack.load({ AUTH_TRUSTED_PROXIES: MESH })).getAuth();
    }, 60_000);

    it('counts the address after the mesh hops are taken off', async () => {
      const [first, second] = [newClientAddress(), newClientAddress()];

      expect(
        await statuses(behind, [`${first}, ${meshHop}`, `${first}, ${meshHop}`, `${first}, ${meshHop}`, `${first}, ${meshHop}`, `${second}, ${meshHop}`])
      ).toEqual([200, 200, 200, 429, 200]);
    });

    it('does not give a client a fresh count for an address it made up', async () => {
      const real = newClientAddress();

      const answers = await statuses(
        behind,
        ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4'].map((made) => `${made}, ${real}, ${meshHop}`)
      );

      expect(answers).toEqual([200, 200, 200, 429]);
    });
  });
});
