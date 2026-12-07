import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fakeKeycloak, signIn } from './fake-keycloak.js';
import { fakeUpstream, loadApp } from './helpers.js';

let provider;
let upstream;
let app;

before(async () => {
  provider = await fakeKeycloak();
  upstream = await fakeUpstream();
  app = await loadApp(upstream.url, {
    // Two sign-ins (/api/login and /callback each) spend four of the peer's six
    ADMIN_API_RATE_LIMIT: '6',
    KEYCLOAK_ENABLED: 'true',
    KEYCLOAK_ISSUER_BASE_URL: provider.issuer,
    KEYCLOAK_CLIENT_ID: 'osaan-admin-ui',
    KEYCLOAK_CLIENT_SECRET: 'stand-in-secret',
  });
});

after(async () => {
  await app?.close();
  await upstream?.close();
  await provider?.close();
});

test('exceeding one signed-in admin’s budget stops proxying without limiting another admin', async () => {
  const path = '/api/v1/skills';
  const first = await signIn(app.url, provider);
  provider.subject = 'a1b2c3d4-0001-4000-a000-000000000002';
  const second = await signIn(app.url, provider);

  for (let i = 0; i < 6; i++) {
    const res = await first.fetch(app.url + path);
    assert.equal(res.status, 200);
    await res.arrayBuffer();
  }

  const limited = await first.fetch(app.url + path);
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('content-type'), /^application\/problem\+json/);
  const retryAfter = Number(limited.headers.get('retry-after'));
  assert.ok(retryAfter > 0 && retryAfter <= 60);
  assert.deepEqual(await limited.json(), {
    type: 'https://problems.osaan.fi/too-many-requests',
    title: 'Too Many Requests',
    status: 429,
    detail: 'Too many requests. Try again later.',
    instance: path,
  });
  assert.equal(upstream.requests.length, 6);

  const allowed = await second.fetch(app.url + path);
  assert.equal(allowed.status, 200);
  await allowed.arrayBuffer();
  assert.equal(upstream.requests.length, 7);
});

test('anonymous requests use the peer budget even when forwarding headers differ', async () => {
  const requests = upstream.requests.length;
  const statuses = [];
  for (const address of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) {
    const res = await fetch(app.url + '/api/v1/skills', {
      headers: { 'x-forwarded-for': address },
    });
    statuses.push(res.status);
    await res.arrayBuffer();
  }

  assert.deepEqual(statuses, [401, 401, 429]);
  assert.equal(upstream.requests.length, requests);
});
