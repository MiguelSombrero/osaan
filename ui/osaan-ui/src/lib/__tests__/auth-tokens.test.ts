// @vitest-environment node
// The Keycloak access token the server sends to the services: kept in
// PostgreSQL, renewed with the refresh token, never shown to the browser.
// Real PostgreSQL and Valkey on Compose's images and a fake Keycloak. Needs Docker.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_URL, CookieJar, signIn, expireAccessTokens, startAuthStack, type AuthStack, type LoadedAuth } from '@/test/auth-harness';
import { USERS, type FakeUser } from '@/test/fake-keycloak';

type Tokens = typeof import('@/lib/auth/tokens');
type Errors = typeof import('@/lib/auth/errors');
type SessionTokensModule = typeof import('@/lib/auth/session-tokens');
type AuthContext = import('@/lib/auth/session-tokens').AuthContext;

let stack: AuthStack;
let loaded: LoadedAuth;
let tokens: Tokens;
let errors: Errors;
let sessionTokens: SessionTokensModule;

async function loadAll() {
  loaded = await stack.load();
  tokens = await import('@/lib/auth/tokens');
  errors = await import('@/lib/auth/errors');
  sessionTokens = await import('@/lib/auth/session-tokens');
  return { loaded, tokens, errors };
}

/** A signed-in browser, as the headers the server receives with its requests */
async function signedIn(user: FakeUser = USERS.liisa) {
  const auth = await loaded.getAuth();
  const { jar } = await signIn(auth, stack.idp, user);
  return { jar, headers: new Headers({ cookie: jar.header }), auth };
}

/** Every key and value in Valkey, and every row of the tables that can hold a token */
async function dumpStores(): Promise<string> {
  const entries: unknown[] = [];
  for (const key of await stack.inspector!.keys('*')) {
    if ((await stack.inspector!.type(key)) === 'string') entries.push(key, await stack.inspector!.get(key));
    else entries.push(key);
  }
  const tables = await stack.admin.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'auth'`);
  for (const { tablename } of tables.rows) {
    entries.push((await stack.admin.query(`SELECT * FROM auth."${tablename}"`)).rows);
  }
  return JSON.stringify(entries);
}

/** The stored tokens of the session these headers carry, in plain text */
async function tokensOf(headers: Headers) {
  const auth = await loaded.getAuth();
  const session = await auth.api.getSession({ headers });
  const context = (await auth.$context) as unknown as AuthContext;
  const stored = await sessionTokens.readSessionTokens(context, session!.session.token);
  return { context, sessionToken: session!.session.token, stored: stored! };
}

/** Signs out in the app, then follows the Keycloak logout URL as the browser would */
async function signOut({ auth, jar }: Awaited<ReturnType<typeof signedIn>>) {
  const response = await auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-out`, {
      method: 'POST',
      headers: { origin: BASE_URL, cookie: jar.header, 'content-type': 'application/json' },
      body: '{}',
    })
  );
  const { url } = (await response.json()) as { url: string };
  await fetch(url, { redirect: 'manual' });
  return new URL(url);
}

const claimsOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
const subjectOf = (jwt: string) => claimsOf(jwt).sub;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  stack = await startAuthStack();
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  vi.restoreAllMocks();
}, 60_000);

beforeEach(async () => {
  stack.idp.refreshMode = 'ok';
  stack.idp.refreshDelayMs = 0;
  stack.idp.refreshCalls = 0;
  stack.idp.accessTokenLifetime = 300;
  await loadAll();
});

afterEach(async () => {
  await loaded.resetAuth();
});

describe('a valid access token', () => {
  it('is the plain Keycloak token of the signed-in user, with no call to Keycloak', async () => {
    const { headers } = await signedIn(USERS.liisa);

    const token = await tokens.getAccessToken(headers);

    expect(subjectOf(token)).toBe(USERS.liisa.sub);
    expect(stack.idp.refreshCalls).toBe(0);
  });
});

describe('an expired access token', () => {
  it('is renewed with the refresh token, stored encrypted, and used until it runs out again', async () => {
    const { headers } = await signedIn(USERS.liisa);
    const before = (await tokensOf(headers)).stored;
    await expireAccessTokens(stack);

    const renewed = await tokens.getAccessToken(headers);
    const again = await tokens.getAccessToken(headers);

    expect(stack.idp.refreshCalls).toBe(1);
    expect(again).toBe(renewed);
    expect(subjectOf(renewed)).toBe(USERS.liisa.sub);
    const after = (await tokensOf(headers)).stored;
    expect(after.accessToken).toBe(renewed);
    expect(after.refreshToken).not.toBe(before.refreshToken);
    expect(after.accessTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect(await dumpStores()).not.toContain(after.refreshToken);
  });

  it('is renewed once when many requests arrive at once, and they all succeed', async () => {
    const { headers, auth } = await signedIn(USERS.mikko);
    await expireAccessTokens(stack);
    stack.idp.refreshDelayMs = 300;

    const results = await Promise.all(Array.from({ length: 12 }, () => tokens.getAccessToken(headers)));

    expect(stack.idp.refreshCalls).toBe(1);
    expect(new Set(results).size).toBe(1);
    expect(await auth.api.getSession({ headers })).not.toBeNull();
  });

  it('succeeds for every request when two replicas renew at once and Keycloak rotates refresh tokens', async () => {
    stack.idp.refreshMode = 'rotate';
    const first = await signedIn(USERS.anna);
    await expireAccessTokens(stack);
    stack.idp.refreshDelayMs = 300;
    // The second replica: its own modules, so its own pool and no shared renewals
    const secondTokens = await (async () => {
      const copy = await stack.load();
      const copyTokens = await import('@/lib/auth/tokens');
      return { copy, copyTokens };
    })();
    // Loading again replaced the first copy's modules in the registry only
    const results = await Promise.allSettled([
      tokens.getAccessToken(first.headers),
      secondTokens.copyTokens.getAccessToken(first.headers),
    ]);
    await secondTokens.copy.resetAuth();

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(stack.idp.refreshCalls).toBe(2);
    const session = await (await loaded.getAuth()).api.getSession({ headers: first.headers });
    expect(session).not.toBeNull();
  });

  it('keeps the session of the replica that loses the race when the winner stores the renewed tokens late', async () => {
    stack.idp.refreshMode = 'rotate';
    const first = await signedIn(USERS.anna);
    await expireAccessTokens(stack);
    stack.idp.refreshDelayMs = 300;
    const second = await stack.load();
    const secondTokens = await import('@/lib/auth/tokens');
    // Whichever replica Keycloak answers first wins, and its write lands after the loser's rejection
    const writeLate = async (auth: Awaited<ReturnType<LoadedAuth['getAuth']>>) => {
      const { internalAdapter } = await auth.$context;
      const write = internalAdapter.updateVerificationByIdentifier.bind(internalAdapter);
      vi.spyOn(internalAdapter, 'updateVerificationByIdentifier').mockImplementation(async (...args) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return write(...args);
      });
    };
    await writeLate(await second.getAuth());
    await writeLate(await loaded.getAuth());

    const results = await Promise.allSettled([
      tokens.getAccessToken(first.headers),
      secondTokens.getAccessToken(first.headers),
    ]);
    await second.resetAuth();

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await (await loaded.getAuth()).api.getSession({ headers: first.headers })).not.toBeNull();
  });
});

// A rejection waits up to REFRESH_TIMEOUT_MS for another replica's write before it ends the session
describe('a refresh Keycloak rejects', () => {
  it('requires a new sign-in and ends the session', async () => {
    const { headers, auth, jar } = await signedIn(USERS.liisa);
    const sessionToken = decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);
    await expireAccessTokens(stack);
    stack.idp.refreshMode = 'invalid_grant';

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);

    expect(await auth.api.getSession({ headers })).toBeNull();
    expect(await stack.inspector!.exists(`auth:${sessionToken}`)).toBe(0);
    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);
  }, 15_000);

  it('lets the user sign in again and get a working token', async () => {
    const { headers } = await signedIn(USERS.liisa);
    await expireAccessTokens(stack);
    stack.idp.refreshMode = 'invalid_grant';
    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);

    stack.idp.refreshMode = 'ok';
    const fresh = await signedIn(USERS.liisa);

    expect(subjectOf(await tokens.getAccessToken(fresh.headers))).toBe(USERS.liisa.sub);
  }, 15_000);
});

describe('a refresh that fails for a temporary reason', () => {
  it.each([
    ['Keycloak answers 503', 'unavailable'],
    ['the connection is reset', 'reset'],
  ] as const)('keeps the session and reports it as retryable when %s', async (_name, mode) => {
    const { headers, auth } = await signedIn(USERS.liisa);
    const before = (await tokensOf(headers)).stored;
    await expireAccessTokens(stack);
    stack.idp.refreshMode = mode;

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(await auth.api.getSession({ headers })).not.toBeNull();
    expect((await tokensOf(headers)).stored.refreshToken).toBe(before.refreshToken);

    // Keycloak is back: the same session carries on
    stack.idp.refreshMode = 'ok';
    expect(subjectOf(await tokens.getAccessToken(headers))).toBe(USERS.liisa.sub);
  });

  it('keeps the session when the renewed tokens cannot be stored', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    await expireAccessTokens(stack);
    const store = vi
      .spyOn((await auth.$context).internalAdapter, 'updateVerificationByIdentifier')
      .mockRejectedValueOnce(new Error('Connection terminated'));

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(await auth.api.getSession({ headers })).not.toBeNull();
    store.mockRestore();
  });

  it('keeps the session when Keycloak does not answer in time', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    await expireAccessTokens(stack);
    stack.idp.refreshDelayMs = 7000;

    const started = Date.now();
    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(Date.now() - started).toBeLessThan(6500);
    expect(await auth.api.getSession({ headers })).not.toBeNull();
  }, 15_000);
});

// Every access token runs out at once, so each call renews with the session's own refresh token
describe('two sessions of one user', () => {
  async function twoSessions() {
    stack.idp.accessTokenLifetime = 1;
    const first = await signedIn(USERS.liisa);
    const second = await signedIn(USERS.liisa);
    return { first, second };
  }

  it('leaves the earlier one signed in and renewing when the later one signs out', async () => {
    const { first, second } = await twoSessions();

    await signOut(second);

    expect(subjectOf(await tokens.getAccessToken(first.headers))).toBe(USERS.liisa.sub);
    expect(await first.auth.api.getSession({ headers: first.headers })).not.toBeNull();
  }, 15_000);

  it('ends only the session whose refresh Keycloak rejects', async () => {
    const { first, second } = await twoSessions();
    // Ended in Keycloak alone, as an administrator would
    const { sid } = claimsOf(await tokens.getAccessToken(first.headers));
    stack.idp.endSession(sid);

    await expect(tokens.getAccessToken(first.headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);

    expect(await first.auth.api.getSession({ headers: first.headers })).toBeNull();
    expect(subjectOf(await tokens.getAccessToken(second.headers))).toBe(USERS.liisa.sub);
  }, 15_000);

  it('gives sessions that sign in at the same moment their own tokens', async () => {
    await signedIn(USERS.liisa);

    const sessions = await Promise.all(Array.from({ length: 5 }, () => signedIn(USERS.liisa)));
    const sids = await Promise.all(
      sessions.map(async ({ headers }) => claimsOf(await tokens.getAccessToken(headers)).sid)
    );

    expect(new Set(sids).size).toBe(5);
  });

  it('keeps no token readable in a store, and none of a session that signed out', async () => {
    const { first, second } = await twoSessions();
    const sessionToken = decodeURIComponent(second.jar.header.match(/session_token=([^.;]+)/)![1]);
    await tokens.getAccessToken(second.headers);

    const before = await dumpStores();
    await signOut(second);
    const after = await dumpStores();

    expect(before).toContain(sessionToken);
    expect(before).not.toMatch(/eyJ[\w-]+\.eyJ/);
    for (const refresh of stack.idp.issuedRefreshTokens) expect(before).not.toContain(refresh);
    expect(after).not.toContain(sessionToken);
    expect(await tokens.getAccessToken(first.headers)).toBeTruthy();
  });
});

describe('no session', () => {
  it('requires sign-in without a cookie, or with one that names no session', async () => {
    await expect(tokens.getAccessToken(new Headers())).rejects.toBeInstanceOf(errors.SignInRequiredError);

    const jar = new CookieJar();
    jar.set('better-auth.session_token', 'forged.signature');
    await expect(tokens.getAccessToken(new Headers({ cookie: jar.header }))).rejects.toBeInstanceOf(
      errors.SignInRequiredError
    );
  });

  it('is not the same as a session store that is not answering', async () => {
    const { headers } = await signedIn(USERS.liisa);
    const context = (await (await loaded.getAuth()).$context) as unknown as AuthContext;
    const away = vi
      .spyOn(context.internalAdapter, 'findVerificationValue')
      .mockRejectedValueOnce(new Error('Connection terminated'));

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);
    away.mockRestore();
  });

  // What a browser signed in before tokens were kept per session finds: nothing to renew with
  it('requires a new sign-in for a session that has no tokens', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    const { context, sessionToken } = await tokensOf(headers);
    await sessionTokens.removeSessionTokens(context, sessionToken);

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);

    expect(await auth.api.getSession({ headers })).toBeNull();
  });

  it('signs out a session that has no tokens without naming any to Keycloak', async () => {
    const session = await signedIn(USERS.liisa);
    const { context, sessionToken } = await tokensOf(session.headers);
    await sessionTokens.removeSessionTokens(context, sessionToken);

    const logout = await signOut(session);

    expect(logout.searchParams.has('id_token_hint')).toBe(false);
  });

  it('gives no tokens back to a session that signs out while they are being renewed', async () => {
    const session = await signedIn(USERS.liisa);
    const { sessionToken } = await tokensOf(session.headers);
    await expireAccessTokens(stack);
    const { valkeySecondaryStorage } = await import('@/lib/auth/secondary-storage');
    const read = valkeySecondaryStorage.get.bind(valkeySecondaryStorage);
    const recordKey = `verification:session-tokens:${sessionToken}`;
    let reads = 0;
    const racing = vi.spyOn(valkeySecondaryStorage, 'get').mockImplementation(async (key) => {
      const value = await read(key);
      // The second read is the store's own, between which and its write the sign-out falls
      if (key === recordKey && ++reads === 2) await signOut(session);
      return value;
    });

    await tokens.getAccessToken(session.headers);
    racing.mockRestore();

    expect(await stack.inspector!.exists(`auth:${recordKey}`)).toBe(0);
  });

  it('keeps the tokens as long as the session, when using the app slides its expiry', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    const { sessionToken } = await tokensOf(headers);
    const recordKey = `auth:verification:session-tokens:${sessionToken}`;
    // As if the sign-in was two hours ago: the next read of the session slides it
    const stored = JSON.parse((await stack.inspector!.get(`auth:${sessionToken}`))!);
    const earlier = new Date(Date.now() + 22 * 3_600_000).toISOString();
    stored.session.expiresAt = earlier;
    await stack.inspector!.set(`auth:${sessionToken}`, JSON.stringify(stored), { KEEPTTL: true });
    const record = JSON.parse((await stack.inspector!.get(recordKey))!);
    await stack.inspector!.set(recordKey, JSON.stringify({ ...record, expiresAt: earlier }), { EX: 22 * 3600 });

    await auth.api.getSession({ headers });

    expect(await stack.inspector!.ttl(recordKey)).toBeGreaterThan(23 * 3600);
  });
});
