// In k3d the backend calls Keycloak at its in-cluster Service, while tokens keep
// the issuer browsers see. The public host here resolves to nothing, so any call
// the backend made to it would fail the sign-in or the renewal.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ACCESS_TOKEN_LIFETIME, fakeKeycloak, signIn } from './fake-keycloak.js';
import { fakeUpstream, loadApp } from './helpers.js';

const PUBLIC = 'https://keycloak.public.invalid/realms/osaan';

let provider;
let upstream;
let app;

before(async () => {
  provider = await fakeKeycloak({ publicIssuer: PUBLIC });
  upstream = await fakeUpstream();
  app = await loadApp(upstream.url, {
    KEYCLOAK_ENABLED: 'true',
    KEYCLOAK_ISSUER_BASE_URL: PUBLIC,
    KEYCLOAK_BACKCHANNEL_URL: provider.backchannelUrl,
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

test('signs in and renews through the back channel, and sends browsers to the public host', async t => {
  const cookies = await signIn(app.url, provider);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + (ACCESS_TOKEN_LIFETIME + 60) * 1000 });

  const res = await cookies.fetch(`${app.url}/api/v1/skills`);

  assert.equal(res.status, 200);
  assert.deepEqual(provider.grants, ['authorization_code', 'refresh_token']);
  const [, refreshed] = provider.issuedAccessTokens;
  assert.equal(upstream.requests[0].headers.authorization, `Bearer ${refreshed}`);

  const login = await fetch(`${app.url}/api/login`, { redirect: 'manual' });
  assert.ok(login.headers.get('location').startsWith(`${PUBLIC}/auth?`));
  const logout = await cookies.fetch(`${app.url}/api/logout`);
  assert.ok(logout.headers.get('location').startsWith(`${PUBLIC}/logout?`));
});
