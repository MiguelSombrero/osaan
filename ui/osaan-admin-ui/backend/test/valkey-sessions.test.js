// The backend with sign-in on and Redis on, as in k3d: sessions are kept in a
// real Valkey, on the image Compose runs. Needs Docker.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createClient } from 'redis';
import { GenericContainer, Wait } from 'testcontainers';
import { ACCESS_TOKEN_LIFETIME, fakeKeycloak, signIn } from './fake-keycloak.js';
import { assertAuthProblem, fakeUpstream, loadApp } from './helpers.js';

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

// A signed-in browser and the key its session is under
async function signedIn() {
  await inspector.flushAll();
  const cookies = await signIn(app.url, provider);
  const [key] = await inspector.keys('*');
  return { cookies, key };
}

const assertUnavailable = async cookies => {
  await assertAuthProblem(await cookies.fetch(`${app.url}/api/v1/skills`), 503, '/api/v1/skills');
};

test('a session Valkey refuses to read answers 503 and is kept', async () => {
  const { cookies, key } = await signedIn();
  await inspector.sendCommand(['ACL', 'SETUSER', APP.username, '-get']);
  try {
    await assertUnavailable(cookies);
    await assertAuthProblem(await cookies.fetch(`${app.url}/api/user`), 503, '/api/user');
  } finally {
    await inspector.sendCommand(['ACL', 'SETUSER', APP.username, '+get']);
  }

  assert.equal(await inspector.exists(key), 1);
  assert.equal((await cookies.fetch(`${app.url}/api/v1/skills`)).status, 200);
});

test('a Valkey that does not answer is a 503, not a hang', { timeout: 20_000 }, async () => {
  const { cookies } = await signedIn();
  await inspector.sendCommand(['CLIENT', 'PAUSE', '4000', 'ALL']);
  const started = Date.now();
  try {
    await assertUnavailable(cookies);
    assert.ok(Date.now() - started < 5000, `answered in ${Date.now() - started} ms`);
  } finally {
    await inspector.sendCommand(['CLIENT', 'UNPAUSE']);
  }

  assert.equal((await cookies.fetch(`${app.url}/api/v1/skills`)).status, 200);
});

test('a refused refresh removes the session from Valkey', async t => {
  const { cookies, key } = await signedIn();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + (ACCESS_TOKEN_LIFETIME + 60) * 1000 });
  t.after(() => (provider.refreshSucceeds = true));
  provider.refreshSucceeds = false;

  const res = await cookies.fetch(`${app.url}/api/v1/skills`);

  await assertAuthProblem(res, 401, '/api/v1/skills');
  assert.equal(await inspector.exists(key), 0);
});
