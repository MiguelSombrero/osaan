import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

export interface FakeUser {
  sub: string;
  username: string;
  email: string;
  name: string;
  roles: string[];
}

export const USERS = {
  anna: { sub: 'u-anna', username: 'anna', email: 'anna@example.com', name: 'Anna Korhonen', roles: ['ADMIN'] },
  mikko: { sub: 'u-mikko', username: 'mikko', email: 'mikko@example.com', name: 'Mikko Virtanen', roles: ['MANAGER', 'USER'] },
  liisa: { sub: 'u-liisa', username: 'liisa', email: 'liisa@example.com', name: 'Liisa Lahtinen', roles: ['USER'] },
} satisfies Record<string, FakeUser>;

/** How the token endpoint answers a refresh_token grant */
export type RefreshMode = 'ok' | 'invalid_grant' | 'unavailable' | 'reset' | 'rotate';

const b64 = (value: object | Buffer) =>
  (Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value))).toString('base64url');

/**
 * A stand-in for Keycloak, enough for Better Auth's sign-in, refresh and
 * sign-out: OIDC discovery, JWKS, token, user info and end-session endpoints,
 * with ID tokens signed for real so that Better Auth's verification runs.
 */
export class FakeKeycloak {
  private server!: Server;
  private privateKey!: KeyObject;
  private jwk!: Record<string, unknown>;
  private codes = new Map<string, { user: FakeUser; nonce?: string }>();
  /** Each refresh token with the Keycloak session it was issued to */
  private refreshTokens = new Map<string, { user: FakeUser; sid: string }>();
  /** Every refresh token ever issued, to check that none of them is readable in a store */
  issuedRefreshTokens: string[] = [];
  port = 0;

  refreshMode: RefreshMode = 'ok';
  /** Keeps a refresh grant waiting, so concurrent callers overlap */
  refreshDelayMs = 0;
  /** What the next access tokens say about their lifetime, in seconds */
  accessTokenLifetime = 300;
  refreshCalls = 0;
  logoutRequests: URL[] = [];
  private counter = 0;

  /**
   * The address browsers use, when it differs from the one the app calls. The
   * stand-in then answers as Keycloak with hostname-backchannel-dynamic does:
   * the issuer and the browser's endpoints are public, the rest are its own.
   */
  publicIssuer?: string;

  /** Where the stand-in listens */
  get backchannelUrl(): string {
    return `http://127.0.0.1:${this.port}/realms/osaan`;
  }

  get issuer(): string {
    return this.publicIssuer ?? this.backchannelUrl;
  }

  async start(): Promise<void> {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    this.privateKey = privateKey;
    this.jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', use: 'sig', alg: 'RS256' };
    this.server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.port = (this.server.address() as { port: number }).port;
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  /** The code Keycloak would hand the browser after the user signed in */
  issueCode(user: FakeUser, authorizeUrl: string): string {
    const code = `code-${++this.counter}-${randomBytes(4).toString('hex')}`;
    this.codes.set(code, { user, nonce: new URL(authorizeUrl).searchParams.get('nonce') ?? undefined });
    return code;
  }

  /** Ends one Keycloak session: a sign-out there, or an administrator's */
  endSession(sid: string): void {
    for (const [token, issued] of this.refreshTokens) if (issued.sid === sid) this.refreshTokens.delete(token);
  }

  private jwt(claims: Record<string, unknown>): string {
    const head = b64({ alg: 'RS256', typ: 'JWT', kid: 'test-key' });
    const body = b64({ iss: this.issuer, iat: Math.floor(Date.now() / 1000), ...claims });
    const signature = sign('RSA-SHA256', Buffer.from(`${head}.${body}`), this.privateKey);
    return `${head}.${body}.${b64(signature)}`;
  }

  private accessToken(user: FakeUser, sid: string): string {
    return this.jwt({
      sub: user.sub,
      sid,
      typ: 'Bearer',
      azp: 'osaan-ui',
      preferred_username: user.username,
      exp: Math.floor(Date.now() / 1000) + this.accessTokenLifetime,
      jti: `access-${++this.counter}`,
      realm_access: { roles: [...user.roles, 'default-roles-osaan'] },
    });
  }

  private tokenResponse(user: FakeUser, sid: string, nonce?: string) {
    const refresh = `refresh-${++this.counter}-${randomBytes(4).toString('hex')}`;
    this.refreshTokens.set(refresh, { user, sid });
    this.issuedRefreshTokens.push(refresh);
    return {
      access_token: this.accessToken(user, sid),
      expires_in: this.accessTokenLifetime,
      refresh_token: refresh,
      refresh_expires_in: 1800,
      token_type: 'Bearer',
      scope: 'openid email profile',
      id_token: this.jwt({
        sub: user.sub,
        sid,
        aud: 'osaan-ui',
        azp: 'osaan-ui',
        exp: Math.floor(Date.now() / 1000) + 300,
        preferred_username: user.username,
        email: user.email,
        name: user.name,
        ...(nonce ? { nonce } : {}),
      }),
    };
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', this.backchannelUrl);
    const path = url.pathname.replace('/realms/osaan', '');
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (path === '/.well-known/openid-configuration') {
      const browser = `${this.issuer}/protocol/openid-connect`;
      const own = `${this.backchannelUrl}/protocol/openid-connect`;
      return json(200, {
        issuer: this.issuer,
        authorization_endpoint: `${browser}/auth`,
        token_endpoint: `${own}/token`,
        userinfo_endpoint: `${own}/userinfo`,
        end_session_endpoint: `${browser}/logout`,
        jwks_uri: `${own}/certs`,
        id_token_signing_alg_values_supported: ['RS256'],
      });
    }
    if (path === '/protocol/openid-connect/certs') return json(200, { keys: [this.jwk] });

    if (path === '/protocol/openid-connect/userinfo') {
      const token = (req.headers.authorization ?? '').replace('Bearer ', '');
      const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString() || '{}');
      const user = Object.values(USERS).find((candidate) => candidate.sub === claims.sub);
      if (!user) return json(401, { error: 'invalid_token' });
      return json(200, { sub: user.sub, email: user.email, email_verified: true, name: user.name, preferred_username: user.username });
    }

    if (path === '/protocol/openid-connect/logout') {
      this.logoutRequests.push(url);
      // As Keycloak does: the session the hint names ends, and its refresh tokens with it
      const hint = url.searchParams.get('id_token_hint');
      if (hint) this.endSession(JSON.parse(Buffer.from(hint.split('.')[1], 'base64url').toString()).sid);
      res.writeHead(302, { location: url.searchParams.get('post_logout_redirect_uri') ?? '/' });
      return void res.end();
    }

    if (path === '/protocol/openid-connect/token' && req.method === 'POST') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const form = new URLSearchParams(Buffer.concat(chunks).toString());

      if (form.get('grant_type') === 'authorization_code') {
        const issued = this.codes.get(form.get('code') ?? '');
        if (!issued) return json(400, { error: 'invalid_grant', error_description: 'Code not valid' });
        this.codes.delete(form.get('code')!);
        return json(200, this.tokenResponse(issued.user, `session-${++this.counter}`, issued.nonce));
      }

      if (form.get('grant_type') === 'refresh_token') {
        this.refreshCalls++;
        if (this.refreshDelayMs) await new Promise((resolve) => setTimeout(resolve, this.refreshDelayMs));
        if (this.refreshMode === 'reset') return void req.socket.destroy();
        if (this.refreshMode === 'unavailable') return json(503, { error: 'temporarily_unavailable' });
        const issued = this.refreshTokens.get(form.get('refresh_token') ?? '');
        if (this.refreshMode === 'invalid_grant' || !issued) {
          return json(400, { error: 'invalid_grant', error_description: 'Token is not active' });
        }
        // A realm that revokes a refresh token once it is used
        if (this.refreshMode === 'rotate') this.refreshTokens.delete(form.get('refresh_token')!);
        return json(200, this.tokenResponse(issued.user, issued.sid));
      }
    }

    json(404, { error: 'not_found', path });
  }
}
