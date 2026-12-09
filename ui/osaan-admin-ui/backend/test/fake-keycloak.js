// A stand-in for Keycloak: the parts a sign-in uses (discovery, keys, the
// token endpoint and end-session) and nothing else. Each access token it
// issues is a fresh JWT, so a test can tell a refreshed token from the first.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { listen } from './helpers.js';

// Seconds an issued token lives, as in Keycloak's default realm settings
export const ACCESS_TOKEN_LIFETIME = 300;

// `publicIssuer` is the address browsers use, when it differs from the one the
// backend calls: the stand-in then answers as Keycloak with
// hostname-backchannel-dynamic does, with the issuer and the browser's
// endpoints public and the rest at its own address, `backchannelUrl`.
export async function fakeKeycloak({ clientId = 'osaan-admin-ui', publicIssuer } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const provider = {
    nonce: undefined,
    subject: 'a1b2c3d4-0001-4000-a000-000000000001',
    // When false, a refresh_token grant answers 400 invalid_grant
    refreshSucceeds: true,
    // 'silent' drops every connection; 'failing' answers 503 to everything
    outage: undefined,
    // The realm roles in every access token issued from now on
    roles: ['ADMIN'],
    // Every token request's grant_type, in order
    grants: [],
    issuedAccessTokens: [],
  };

  const jwt = claims => {
    const now = Math.floor(Date.now() / 1000);
    const encode = part => Buffer.from(JSON.stringify(part)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', kid: 'test-key' })}.${encode({
      iss: provider.issuer,
      sub: provider.subject,
      iat: now,
      exp: now + ACCESS_TOKEN_LIFETIME,
      ...claims,
    })}`;
    return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`;
  };

  const tokens = grant => {
    const accessToken = jwt({ jti: randomUUID(), realm_access: { roles: provider.roles } });
    provider.issuedAccessTokens.push(accessToken);
    return {
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME,
      access_token: accessToken,
      refresh_token: 'a-refresh-token',
      id_token: jwt({
        aud: clientId,
        preferred_username: 'anna',
        ...(grant === 'authorization_code' && { nonce: provider.nonce }),
      }),
    };
  };

  const answers = {
    '/.well-known/openid-configuration': () => [
      200,
      {
        issuer: provider.issuer,
        authorization_endpoint: `${provider.issuer}/auth`,
        token_endpoint: `${provider.backchannelUrl}/token`,
        end_session_endpoint: `${provider.issuer}/logout`,
        jwks_uri: `${provider.backchannelUrl}/certs`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
      },
    ],
    '/certs': () => [200, { keys: [jwk] }],
    '/token': body => {
      const grant = new URLSearchParams(body).get('grant_type');
      provider.grants.push(grant);
      if (grant === 'refresh_token' && !provider.refreshSucceeds) {
        return [400, { error: 'invalid_grant', error_description: 'Token is not active' }];
      }
      return [200, tokens(grant)];
    },
  };

  const server = createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      if (provider.outage === 'silent') return req.socket.destroy();
      if (provider.outage === 'failing') return res.writeHead(503).end();
      const path = new URL(req.url, 'http://localhost').pathname.replace('/realms/osaan', '');
      const [status, answer] = answers[path]?.(body) ?? [404, {}];
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(answer));
    });
  });
  provider.backchannelUrl = `${await listen(server)}/realms/osaan`;
  provider.issuer = publicIssuer ?? provider.backchannelUrl;
  provider.close = () => new Promise(resolve => server.close(resolve));
  return provider;
}

// Keeps cookies between requests, as a browser does, and does not follow redirects
export function cookieJar() {
  const jar = new Map();
  return {
    async fetch(url, init = {}) {
      const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
      const res = await fetch(url, {
        ...init,
        redirect: 'manual',
        headers: { ...init.headers, ...(cookie && { cookie }) },
      });
      for (const header of res.headers.getSetCookie()) {
        const [pair] = header.split(';');
        const name = pair.slice(0, pair.indexOf('='));
        const value = pair.slice(pair.indexOf('=') + 1);
        if (value) jar.set(name, value);
        else jar.delete(name);
      }
      return res;
    },
    clear: () => jar.clear(),
  };
}

// Signs in through the backend's /api/login and the provider's callback,
// the way a browser does, and returns the jar holding the session cookie.
export async function signIn(backendUrl, provider) {
  const cookies = cookieJar();
  const login = await cookies.fetch(`${backendUrl}/api/login`);
  if (login.status !== 302) throw new Error(`/api/login answered ${login.status}`);
  const authorize = new URL(login.headers.get('location'));
  provider.nonce = authorize.searchParams.get('nonce');
  const state = authorize.searchParams.get('state');
  const callback = await cookies.fetch(
    `${backendUrl}/callback?code=a-code&state=${encodeURIComponent(state)}`
  );
  if (callback.status !== 302) {
    throw new Error(`/callback answered ${callback.status}: ${await callback.text()}`);
  }
  return cookies;
}
