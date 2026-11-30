// Starts the backend as a local run with sign-in on does: the client secret and
// everything .env.development gives, Redis off included. A stand-in plays
// Keycloak, so the redirects are followed without one.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { cookieJar, fakeKeycloak } from './fake-keycloak.js';
import { listen } from './helpers.js';

const BACKEND_DIR = fileURLToPath(new URL('..', import.meta.url));
const FRONTEND = 'http://localhost:5173/';

let provider;
let backend;

before(
  async () => {
    provider = await fakeKeycloak();
    backend = await startBackend({
      KEYCLOAK_ISSUER_BASE_URL: provider.issuer,
      KEYCLOAK_CLIENT_SECRET: 'stand-in-secret',
    });
  },
  { timeout: 30_000 }
);

after(async () => {
  await backend?.stop();
  await provider?.close();
});

test('signing in and out returns to the Vite frontend', async () => {
  const cookies = cookieJar();

  const login = await cookies.fetch(`${backend.url}/api/login`);
  assert.equal(login.status, 302);
  const authorize = new URL(login.headers.get('location'));
  assert.equal(`${authorize.origin}${authorize.pathname}`, `${provider.issuer}/auth`);
  assert.equal(authorize.searchParams.get('redirect_uri'), 'http://localhost:3000/callback');
  provider.nonce = authorize.searchParams.get('nonce');

  const state = authorize.searchParams.get('state');
  const callback = await cookies.fetch(
    `${backend.url}/callback?code=a-code&state=${encodeURIComponent(state)}`
  );
  assert.equal(callback.status, 302, await callback.text());
  assert.equal(callback.headers.get('location'), FRONTEND);

  const user = await (await cookies.fetch(`${backend.url}/api/user`)).json();
  assert.equal(user.authenticated, true);
  assert.equal(user.user.username, 'anna');
  assert.deepEqual(user.roles, ['ADMIN']);

  const logout = await cookies.fetch(`${backend.url}/api/logout`);
  assert.equal(logout.status, 302);
  const endSession = new URL(logout.headers.get('location'));
  assert.equal(`${endSession.origin}${endSession.pathname}`, `${provider.issuer}/logout`);
  assert.equal(endSession.searchParams.get('post_logout_redirect_uri'), FRONTEND);

  const signedOut = await (await cookies.fetch(`${backend.url}/api/user`)).json();
  assert.equal(signedOut.authenticated, false);
});

test('the development settings are the ones of the Compose realm', () => {
  const env = dotenv.parse(readFileSync(new URL('../.env.development', import.meta.url)));
  const realm = JSON.parse(
    readFileSync(new URL('../../../../keycloak/realms/osaan-realm.json', import.meta.url))
  );
  const client = realm.clients.find(c => c.clientId === env.KEYCLOAK_CLIENT_ID);

  assert.ok(client.redirectUris.includes(`${env.BASE_URL}/*`));
  assert.ok(
    client.attributes['post.logout.redirect.uris']
      .split('##')
      .includes(`${env.LOGIN_REDIRECT_URL}*`)
  );
});

// Only PATH comes from the host, so nothing set there reaches the backend
async function startBackend(variables) {
  const port = await freePort();
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: BACKEND_DIR,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      KEYCLOAK_ENABLED: 'true',
      PORT: String(port),
      ...variables,
    },
  });
  let output = '';
  const started = new Promise((resolve, reject) => {
    const read = chunk => {
      output += chunk;
      if (output.includes('Server listening')) resolve();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', code => reject(new Error(`the backend exited with ${code}:\n${output}`)));
  });
  await started;

  return {
    url: `http://127.0.0.1:${port}`,
    stop: async () => {
      if (child.exitCode !== null) return;
      child.kill();
      await once(child, 'exit');
    },
  };
}

async function freePort() {
  const server = createServer();
  const url = await listen(server);
  await new Promise(resolve => server.close(resolve));
  return Number(new URL(url).port);
}
