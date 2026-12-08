// The backend with sign-in on and Redis on, as in k3d: sessions are kept in a
// real Valkey, on the image Compose runs. Needs Docker.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createClient } from 'redis';
import { GenericContainer, Wait } from 'testcontainers';
import { fakeKeycloak, signIn } from './fake-keycloak.js';
import { fakeUpstream, loadApp } from './helpers.js';

const compose = readFileSync(new URL('../../../../docker-compose.yaml', import.meta.url), 'utf8');
const VALKEY_IMAGE = compose.match(/image:\s*(valkey\/valkey:\S+)/)[1];

// The users as k3d declares them: default is off, and the backend's own user is
// held to its keys and commands. The inspector is the test's own look at them.
const acl = readFileSync(new URL('../../../../argocd/apps/valkey-app.yaml', import.meta.url), 'utf8');
const rulesOf = (user) =>
  acl.match(new RegExp(`^ +${user}:\\n(?: +#.*\\n)* +permissions: "(.+)"`, 'm'))[1].split(' ');
const APP = { username: 'osaan-admin-backend', password: 'app-test' };
const INSPECTOR = { username: 'inspector', password: 'inspector-test' };

let valkey;
let inspector;
let provider;
let upstream;
let app;

before(
  async () => {
    valkey = await new GenericContainer(VALKEY_IMAGE)
      .withExposedPorts(6379)
      .withCommand([
        'valkey-server',
        '--user', 'default', 'on', '>unused', ...rulesOf('default'),
        '--user', APP.username, 'on', `>${APP.password}`, ...rulesOf(APP.username),
        '--user', INSPECTOR.username, 'on', `>${INSPECTOR.password}`, '~*', '+@all',
      ])
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();
    provider = await fakeKeycloak();
    upstream = await fakeUpstream();
    app = await loadApp(upstream.url, {
      KEYCLOAK_ENABLED: 'true',
      KEYCLOAK_ISSUER_BASE_URL: provider.issuer,
      KEYCLOAK_CLIENT_ID: 'osaan-admin-ui',
      KEYCLOAK_CLIENT_SECRET: 'stand-in-secret',
      REDIS_ENABLED: 'true',
      REDIS_HOST: valkey.getHost(),
      REDIS_PORT: String(valkey.getMappedPort(6379)),
      REDIS_USERNAME: APP.username,
      REDIS_PASSWORD: APP.password,
    });
    const { redis } = await import('../src/config/redis.js');
    if (!redis.isReady) await once(redis, 'ready');

    inspector = createClient({
      socket: { host: valkey.getHost(), port: valkey.getMappedPort(6379) },
      username: INSPECTOR.username,
      password: INSPECTOR.password,
    });
    await inspector.connect();
  },
  { timeout: 120_000 }
);

after(async () => {
  const { redis } = await import('../src/config/redis.js');
  await redis?.close?.();
  await inspector?.close?.();
  await app?.close();
  await upstream?.close();
  await provider?.close();
  await valkey?.stop();
});

test(`the session is written to Valkey (${VALKEY_IMAGE}) and read back on the next request`, async () => {
  const cookies = await signIn(app.url, provider);

  const keys = await inspector.keys('*');
  assert.match(keys[0] ?? '', /^osaan-admin:/);
  assert.equal(keys.length, 1, `session keys: ${keys}`);
  const stored = await inspector.get(keys[0]);
  assert.match(stored, new RegExp(provider.issuedAccessTokens[0]));

  const user = await (await cookies.fetch(`${app.url}/api/user`)).json();
  assert.equal(user.authenticated, true);
  assert.equal(user.user.username, 'anna');

  const res = await cookies.fetch(`${app.url}/api/v1/skills`);
  assert.equal(res.status, 200);
  // The session is saved before the response ends, not before its headers:
  // read the body so that save cannot land after the delete below.
  await res.text();
  assert.equal(
    upstream.requests.at(-1).headers.authorization,
    `Bearer ${provider.issuedAccessTokens[0]}`
  );

  // The cookie only names the session: without the Valkey entry it signs no one in
  await inspector.del(keys[0]);
  const signedOut = await (await cookies.fetch(`${app.url}/api/user`)).json();
  assert.equal(signedOut.authenticated, false);
});
