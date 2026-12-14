// @vitest-environment node
// The Keycloak access token the server sends to the services: kept in
// PostgreSQL, renewed with the refresh token, never shown to the browser.
// Real PostgreSQL and Valkey on Compose's images and a fake Keycloak. Needs Docker.
import { decryptOAuthToken } from 'better-auth/oauth2';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CookieJar, signIn, startAuthStack, type AuthStack, type LoadedAuth } from '@/test/auth-harness';
import { USERS, type FakeUser } from '@/test/fake-keycloak';

type Tokens = typeof import('@/lib/auth/tokens');
type Errors = typeof import('@/lib/auth/errors');

let stack: AuthStack;
let loaded: LoadedAuth;
let tokens: Tokens;
let errors: Errors;

async function loadAll() {
  loaded = await stack.load();
  tokens = await import('@/lib/auth/tokens');
  errors = await import('@/lib/auth/errors');
  return { loaded, tokens, errors };
}

/** A signed-in browser, as the headers the server receives with its requests */
async function signedIn(user: FakeUser = USERS.liisa) {
  const auth = await loaded.getAuth();
  const { jar } = await signIn(auth, stack.idp, user);
  return { jar, headers: new Headers({ cookie: jar.header }), auth };
}

async function accountOf(user: FakeUser) {
  const { rows } = await stack.admin.query(
    `SELECT a.* FROM auth.account a JOIN auth."user" u ON u.id = a."userId" WHERE u.email = $1`,
    [user.email]
  );
  return rows[0] as { accessToken: string; refreshToken: string; accessTokenExpiresAt: Date; idToken: string };
}

async function expireAccessToken(user: FakeUser) {
  await stack.admin.query(
    `UPDATE auth.account SET "accessTokenExpiresAt" = now() - interval '1 minute'
     WHERE "userId" = (SELECT id FROM auth."user" WHERE email = $1)`,
    [user.email]
  );
}

const subjectOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).sub;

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
    const before = await accountOf(USERS.liisa);
    await expireAccessToken(USERS.liisa);

    const renewed = await tokens.getAccessToken(headers);
    const again = await tokens.getAccessToken(headers);

    expect(stack.idp.refreshCalls).toBe(1);
    expect(again).toBe(renewed);
    expect(subjectOf(renewed)).toBe(USERS.liisa.sub);
    const after = await accountOf(USERS.liisa);
    expect(after.accessToken).not.toBe(before.accessToken);
    expect(after.accessToken).not.toMatch(/^eyJ/);
    expect(after.refreshToken).not.toBe(before.refreshToken);
    expect(new Date(after.accessTokenExpiresAt).getTime()).toBeGreaterThan(Date.now());
    const context = (await (await loaded.getAuth()).$context) as never;
    expect(await decryptOAuthToken(after.accessToken, context)).toBe(renewed);
  });

  it('is renewed once when many requests arrive at once, and they all succeed', async () => {
    const { headers, auth } = await signedIn(USERS.mikko);
    await expireAccessToken(USERS.mikko);
    stack.idp.refreshDelayMs = 300;

    const results = await Promise.all(Array.from({ length: 12 }, () => tokens.getAccessToken(headers)));

    expect(stack.idp.refreshCalls).toBe(1);
    expect(new Set(results).size).toBe(1);
    expect(await auth.api.getSession({ headers })).not.toBeNull();
  });

  it('succeeds for every request when two replicas renew at once and Keycloak rotates refresh tokens', async () => {
    stack.idp.refreshMode = 'rotate';
    const first = await signedIn(USERS.anna);
    await expireAccessToken(USERS.anna);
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
    await expireAccessToken(USERS.anna);
    stack.idp.refreshDelayMs = 300;
    const second = await stack.load();
    const secondTokens = await import('@/lib/auth/tokens');
    // Whichever replica Keycloak answers first wins, and its write lands after the loser's rejection
    const writeLate = async (auth: Awaited<ReturnType<LoadedAuth['getAuth']>>) => {
      const { internalAdapter } = await auth.$context;
      const write = internalAdapter.updateAccount.bind(internalAdapter);
      vi.spyOn(internalAdapter, 'updateAccount').mockImplementation(async (...args) => {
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

describe('a sign-in after an earlier renewal', () => {
  it('renews its own token although the earlier refresh token has since expired', async () => {
    const first = await signedIn(USERS.liisa);
    await expireAccessToken(USERS.liisa);
    await tokens.getAccessToken(first.headers);
    // Time passes: the refresh token of that renewal is no longer good
    await stack.admin.query(
      `UPDATE auth.account SET "refreshTokenExpiresAt" = now() - interval '1 day'
       WHERE "userId" = (SELECT id FROM auth."user" WHERE email = $1)`,
      [USERS.liisa.email]
    );

    const later = await signedIn(USERS.liisa);
    await expireAccessToken(USERS.liisa);

    expect(subjectOf(await tokens.getAccessToken(later.headers))).toBe(USERS.liisa.sub);
    expect(stack.idp.refreshCalls).toBe(2);
  });
});

// A rejection waits up to REFRESH_TIMEOUT_MS for another replica's write before it ends the session
describe('a refresh Keycloak rejects', () => {
  it('requires a new sign-in and ends the session', async () => {
    const { headers, auth, jar } = await signedIn(USERS.liisa);
    const sessionToken = decodeURIComponent(jar.header.match(/session_token=([^.;]+)/)![1]);
    await expireAccessToken(USERS.liisa);
    stack.idp.refreshMode = 'invalid_grant';

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);

    expect(await auth.api.getSession({ headers })).toBeNull();
    expect(await stack.inspector!.exists(`auth:${sessionToken}`)).toBe(0);
    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.SignInRequiredError);
  }, 15_000);

  it('lets the user sign in again and get a working token', async () => {
    const { headers } = await signedIn(USERS.liisa);
    await expireAccessToken(USERS.liisa);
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
    const before = await accountOf(USERS.liisa);
    await expireAccessToken(USERS.liisa);
    stack.idp.refreshMode = mode;

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(await auth.api.getSession({ headers })).not.toBeNull();
    expect((await accountOf(USERS.liisa)).refreshToken).toBe(before.refreshToken);

    // Keycloak is back: the same session carries on
    stack.idp.refreshMode = 'ok';
    expect(subjectOf(await tokens.getAccessToken(headers))).toBe(USERS.liisa.sub);
  });

  it('keeps the session when the renewed tokens cannot be stored', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    await expireAccessToken(USERS.liisa);
    const store = vi
      .spyOn((await auth.$context).internalAdapter, 'updateAccount')
      .mockRejectedValueOnce(new Error('Connection terminated'));

    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(await auth.api.getSession({ headers })).not.toBeNull();
    store.mockRestore();
  });

  it('keeps the session when Keycloak does not answer in time', async () => {
    const { headers, auth } = await signedIn(USERS.liisa);
    await expireAccessToken(USERS.liisa);
    stack.idp.refreshDelayMs = 7000;

    const started = Date.now();
    await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);

    expect(Date.now() - started).toBeLessThan(6500);
    expect(await auth.api.getSession({ headers })).not.toBeNull();
  }, 15_000);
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
    await stack.admin.query('ALTER TABLE auth.account RENAME TO account_away');
    try {
      await expect(tokens.getAccessToken(headers)).rejects.toBeInstanceOf(errors.AuthUnavailableError);
    } finally {
      await stack.admin.query('ALTER TABLE auth.account_away RENAME TO account');
    }
  });
});
