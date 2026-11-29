// Starts the backend as a local run with sign-in on does: the client secret and
// everything .env.development gives, Redis off included. A stand-in plays
// Keycloak, so the redirects are followed without one.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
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

// The parts of Keycloak a sign-in uses: discovery, keys and the token endpoint
async function fakeKeycloak() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const provider = { nonce: undefined };

  const jwt = claims => {
    const now = Math.floor(Date.now() / 1000);
    const encode = part => Buffer.from(JSON.stringify(part)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', kid: 'test-key' })}.${encode({
      iss: provider.issuer,
      sub: 'a1b2c3d4-0001-4000-a000-000000000001',
      iat: now,
      exp: now + 300,
      ...claims,
    })}`;
    return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`;
  };

  const answers = {
    '/.well-known/openid-configuration': () => ({
      issuer: provider.issuer,
      authorization_endpoint: `${provider.issuer}/auth`,
      token_endpoint: `${provider.issuer}/token`,
      end_session_endpoint: `${provider.issuer}/logout`,
      jwks_uri: `${provider.issuer}/certs`,
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
    }),
    '/certs': () => ({ keys: [jwk] }),
    '/token': () => ({
      token_type: 'Bearer',
      expires_in: 300,
      access_token: jwt({ realm_access: { roles: ['ADMIN'] } }),
      refresh_token: 'a-refresh-token',
      id_token: jwt({ aud: 'osaan-admin-ui', nonce: provider.nonce, preferred_username: 'anna' }),
    }),
  };

  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname.replace('/realms/osaan', '');
    const answer = answers[path];
    res.writeHead(answer ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(answer ? answer() : {}));
  });
  provider.issuer = `${await listen(server)}/realms/osaan`;
  provider.close = () => new Promise(resolve => server.close(resolve));
  return provider;
}

// Keeps cookies between requests, as a browser does, and does not follow redirects
function cookieJar() {
  const jar = new Map();
  return {
    async fetch(url) {
      const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
      const res = await fetch(url, { redirect: 'manual', headers: cookie ? { cookie } : {} });
      for (const header of res.headers.getSetCookie()) {
        const [pair] = header.split(';');
        const name = pair.slice(0, pair.indexOf('='));
        const value = pair.slice(pair.indexOf('=') + 1);
        if (value) jar.set(name, value);
        else jar.delete(name);
      }
      return res;
    },
  };
}
