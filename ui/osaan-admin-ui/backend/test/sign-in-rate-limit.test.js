import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fakeKeycloak } from './fake-keycloak.js';
import { fakeUpstream, loadApp } from './helpers.js';

let provider;
let upstream;
let app;

// The default budget, with sign-in on
before(async () => {
  provider = await fakeKeycloak();
  upstream = await fakeUpstream();
  app = await loadApp(upstream.url, {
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

test('an anonymous peer gets 120 sign-in requests a minute, the OIDC callback included', async () => {
  const get = path => fetch(app.url + path, { redirect: 'manual' });

  for (let i = 1; i <= 120; i++) {
    const res = await get('/api/user');
    assert.equal(res.status, 200, `request ${i}`);
    await res.arrayBuffer();
  }

  const limited = await get('/api/user');
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('content-type'), /^application\/problem\+json/);
  assert.equal((await limited.json()).type, 'https://problems.osaan.fi/too-many-requests');

  // The routes that make the backend or the browser call Keycloak spend the same budget
  for (const path of ['/api/login', '/api/logout', '/callback?code=a-code&state=a-state']) {
    const res = await get(path);
    assert.equal(res.status, 429, path);
    await res.arrayBuffer();
  }
});
