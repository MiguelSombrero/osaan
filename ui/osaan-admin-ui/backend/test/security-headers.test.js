import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { fakeKeycloak } from './fake-keycloak.js';
import { fakeUpstream, loadApp } from './helpers.js';

let provider;
let upstream;
let app;

// Sign-in on, so that the responses express-openid-connect writes are covered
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

// One path for each thing that writes a response
for (const [path, status] of [
  ['/health', 200],
  ['/api/login', 302],
  ['/api/v1/skills', 401],
  ['/callback?code=a-code&state=a-state', 302],
  ['/no-such-path', 404],
]) {
  test(`GET ${path} answers ${status} with the security headers`, async () => {
    const res = await request(app.url).get(path);

    assert.equal(res.status, status);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.equal(res.headers['content-security-policy'], "frame-ancestors 'none'");
    assert.equal(res.headers['x-powered-by'], undefined);
  });
}
