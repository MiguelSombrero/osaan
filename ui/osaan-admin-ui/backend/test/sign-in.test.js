// The backend with sign-in on and Redis off, as in a local run with
// KEYCLOAK_ENABLED=true. A stand-in plays Keycloak.
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { ACCESS_TOKEN_LIFETIME, cookieJar, fakeKeycloak, signIn } from './fake-keycloak.js';
import { assertAuthProblem, fakeUpstream, loadApp } from './helpers.js';

let provider;
let upstream;
let app;

before(async () => {
  provider = await fakeKeycloak();
  upstream = await fakeUpstream();
  app = await loadApp(upstream.url, {
    KEYCLOAK_ENABLED: 'true',
    KEYCLOAK_ISSUER_BASE_URL: provider.issuer,
    KEYCLOAK_CLIENT_ID: 'osaan-admin-ui',
    KEYCLOAK_CLIENT_SECRET: 'stand-in-secret',
    BASE_URL: 'http://localhost:3000',
    LOGIN_REDIRECT_URL: 'http://localhost:5173/',
  });
});

after(async () => {
  await app?.close();
  await upstream?.close();
  await provider?.close();
});

beforeEach(() => {
  upstream.requests.length = 0;
  upstream.reply = { status: 200, body: { content: [] } };
  provider.refreshSucceeds = true;
  provider.outage = undefined;
  provider.roles = ['ADMIN'];
  provider.grants.length = 0;
  provider.issuedAccessTokens.length = 0;
});

const assertUnauthorized = (res, instance) => assertAuthProblem(res, 401, instance);

for (const [method, path] of [
  ['GET', '/api/v1/skills'],
  ['POST', '/api/v1/admin/skills'],
  ['DELETE', '/api/v1/admin/skills/s1'],
]) {
  test(`signed out, ${method} ${path} answers 401 problem+json and reaches no service`, async () => {
    const res = await fetch(`${app.url}${path}`, {
      method,
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      ...(method === 'POST' && { body: JSON.stringify({ name: 'kotlin' }) }),
    });

    await assertUnauthorized(res, path);
    assert.equal(upstream.requests.length, 0);
  });
}

test('signed in, GET /api/v1/skills reaches the skill catalog with the user’s bearer token', async () => {
  const cookies = await signIn(app.url, provider);

  const res = await cookies.fetch(`${app.url}/api/v1/skills?query=ja`);

  assert.equal(res.status, 200);
  assert.equal(upstream.requests.length, 1);
  assert.equal(upstream.requests[0].url, '/v1/skills?query=ja');
  assert.equal(
    upstream.requests[0].headers.authorization,
    `Bearer ${provider.issuedAccessTokens[0]}`
  );
});

// Moves this process's clock past the access token's expiry, for the backend
// and the stand-in Keycloak alike
function expireAccessToken(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + (ACCESS_TOKEN_LIFETIME + 60) * 1000 });
}

test('an expired access token is refreshed before the call', async t => {
  const cookies = await signIn(app.url, provider);
  expireAccessToken(t);

  const res = await cookies.fetch(`${app.url}/api/v1/skills`);

  assert.equal(res.status, 200);
  assert.deepEqual(provider.grants, ['authorization_code', 'refresh_token']);
  const [, refreshed] = provider.issuedAccessTokens;
  assert.equal(upstream.requests[0].headers.authorization, `Bearer ${refreshed}`);
});

test('a refused refresh answers 401 problem+json, reaches no service and ends the session', async t => {
  const cookies = await signIn(app.url, provider);
  expireAccessToken(t);
  provider.refreshSucceeds = false;

  const res = await cookies.fetch(`${app.url}/api/v1/skills`);

  await assertUnauthorized(res, '/api/v1/skills');
  assert.deepEqual(provider.grants, ['authorization_code', 'refresh_token']);
  assert.equal(upstream.requests.length, 0);
  // Keycloak would renew now, but there is no session left to renew
  provider.refreshSucceeds = true;
  await assertUnauthorized(await cookies.fetch(`${app.url}/api/v1/skills`), '/api/v1/skills');
  assert.equal(provider.grants.length, 2);
});

test('GET /api/user reports signed out, and ends the session, when the refresh is refused', async t => {
  const cookies = await signIn(app.url, provider);
  expireAccessToken(t);
  provider.refreshSucceeds = false;

  const res = await cookies.fetch(`${app.url}/api/user`);

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { authenticated: false });
  provider.refreshSucceeds = true;
  await assertUnauthorized(await cookies.fetch(`${app.url}/api/v1/skills`), '/api/v1/skills');
});

for (const [outage, what] of [
  ['silent', 'not answering'],
  ['failing', 'answering 503'],
]) {
  test(`with Keycloak ${what}, an expired token answers 503 and the session is kept`, async t => {
    const cookies = await signIn(app.url, provider);
    expireAccessToken(t);
    provider.outage = outage;

    await assertAuthProblem(
      await cookies.fetch(`${app.url}/api/v1/skills`),
      503,
      '/api/v1/skills'
    );
    await assertAuthProblem(await cookies.fetch(`${app.url}/api/user`), 503, '/api/user');
    assert.equal(upstream.requests.length, 0);

    provider.outage = undefined;
    assert.equal((await cookies.fetch(`${app.url}/api/v1/skills`)).status, 200);
  });
}

test('GET /api/user without a session reports signed out', async () => {
  const res = await cookieJar().fetch(`${app.url}/api/user`);

  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { authenticated: false });
});

test('GET /api/user with a session reports the user and their realm roles', async () => {
  const cookies = await signIn(app.url, provider);

  const res = await cookies.fetch(`${app.url}/api/user`);

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.authenticated, true);
  assert.equal(body.user.username, 'anna');
  assert.deepEqual(body.roles, ['ADMIN']);
});

// The SPA needs the roles of a non-admin to show its 404 page
test('GET /api/user still reports a user without the ADMIN role', async () => {
  provider.roles = ['USER'];
  const cookies = await signIn(app.url, provider);

  const body = await (await cookies.fetch(`${app.url}/api/user`)).json();

  assert.equal(body.authenticated, true);
  assert.deepEqual(body.roles, ['USER']);
});

for (const [method, path] of [
  ['GET', '/api/v1/skills'],
  ['POST', '/api/v1/admin/skills'],
  ['DELETE', '/api/v1/admin/skills/6d5f1c1e-5b0a-4f55-9d0b-0a3a8f3b0f11'],
]) {
  test(`signed in without the ADMIN role, ${method} ${path} answers 404 problem+json and reaches no service`, async () => {
    provider.roles = ['USER'];
    const cookies = await signIn(app.url, provider);

    const res = await cookies.fetch(`${app.url}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(method === 'POST' && { body: JSON.stringify({ name: 'kotlin' }) }),
    });

    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type'), /^application\/problem\+json/);
    const problem = await res.json();
    assert.equal(problem.type, 'https://problems.osaan.fi/not-found');
    assert.equal(problem.instance, path);
    assert.equal(upstream.requests.length, 0);
  });
}

test('a callback with an error redirects to the admin UI, which says the sign-in failed', async () => {
  const cookies = cookieJar();
  const login = await cookies.fetch(`${app.url}/api/login`);
  const state = new URL(login.headers.get('location')).searchParams.get('state');

  const res = await cookies.fetch(
    `${app.url}/callback?error=access_denied&state=${encodeURIComponent(state)}`
  );

  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'http://localhost:5173/?signin=failed');
});

test('GET /api/logout ends the Keycloak session and the backend’s', async () => {
  const cookies = await signIn(app.url, provider);

  const logout = await cookies.fetch(`${app.url}/api/logout`);

  assert.equal(logout.status, 302);
  const endSession = new URL(logout.headers.get('location'));
  assert.equal(`${endSession.origin}${endSession.pathname}`, `${provider.issuer}/logout`);
  assert.equal(endSession.searchParams.get('post_logout_redirect_uri'), 'http://localhost:5173/');
  assert.deepEqual(await (await cookies.fetch(`${app.url}/api/user`)).json(), {
    authenticated: false,
  });
  await assertUnauthorized(await cookies.fetch(`${app.url}/api/v1/skills`), '/api/v1/skills');
});
