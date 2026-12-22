// @vitest-environment node
// Without Valkey a session's tokens are rows in PostgreSQL, which nothing removes by itself.
// Real PostgreSQL on Compose's image and a fake Keycloak. Needs Docker.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BASE_URL, signIn, startAuthStack, type AuthStack } from '@/test/auth-harness';
import { USERS } from '@/test/fake-keycloak';

let stack: AuthStack;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  stack = await startAuthStack({ valkey: false });
}, 180_000);

afterAll(async () => {
  await stack?.stop();
  vi.restoreAllMocks();
}, 60_000);

describe('session tokens without Valkey', () => {
  it('are renewed per session and removed with the session that signs out', async () => {
    const auth = await (await stack.load()).getAuth();
    const { getAccessToken } = await import('@/lib/auth/tokens');
    // Every access token runs out at once, so each call renews with the session's own refresh token
    stack.idp.accessTokenLifetime = 1;
    const first = await signIn(auth, stack.idp, USERS.liisa);
    const second = await signIn(auth, stack.idp, USERS.liisa);
    const headers = new Headers({ cookie: first.jar.header });
    const stored = async () =>
      (await stack.admin.query(`SELECT 1 FROM auth.verification WHERE identifier LIKE 'session-tokens:%'`)).rowCount;
    const renewed = await getAccessToken(headers);
    expect(await stored()).toBe(2);

    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: second.jar.header, 'content-type': 'application/json' },
        body: '{}',
      })
    );
    await fetch(((await response.json()) as { url: string }).url, { redirect: 'manual' });

    expect(await stored()).toBe(1);
    expect(await getAccessToken(headers)).not.toBe(renewed);
  });
});
