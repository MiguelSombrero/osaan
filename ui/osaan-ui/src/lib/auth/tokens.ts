import { config } from '../config';
import { getAuth, type Auth } from './index';
import { AuthUnavailableError, SignInRequiredError } from './errors';
import { keycloakUrls } from './options';
import {
  readSessionTokens,
  removeSessionTokens,
  replaceSessionTokens,
  type AuthContext,
  type SessionTokens,
} from './session-tokens';

// An access token about to run out is renewed first, so that it is still good
// when the service it is sent to checks it
const RENEW_BEFORE_MS = 30_000;
const REFRESH_TIMEOUT_MS = 5_000;
const REREAD_INTERVAL_MS = 100;

/** Renewals in progress in this process, by session: concurrent requests share one */
const renewals = new Map<string, Promise<string>>();

function isFresh(tokens: SessionTokens): boolean {
  return (
    !!tokens.accessTokenExpiresAt &&
    tokens.accessTokenExpiresAt.getTime() - Date.now() > RENEW_BEFORE_MS
  );
}

/**
 * A Keycloak access token for the signed-in user, to send to a service. It
 * stays on the server: it is read from the session's store, renewed with the
 * session's refresh token when it has run out, and never put in a response to
 * the browser.
 *
 * @throws SignInRequiredError when there is no session, it has no tokens, or
 *   Keycloak rejected the refresh grant (the session is ended)
 * @throws AuthUnavailableError when the session or the renewal could not be
 *   checked right now (the session is kept)
 */
export async function getAccessToken(headers: Headers): Promise<string> {
  let auth: Auth;
  let context: AuthContext;
  let session: Awaited<ReturnType<Auth['api']['getSession']>>;
  let tokens: SessionTokens | null = null;
  try {
    auth = await getAuth();
    context = (await auth.$context) as unknown as AuthContext;
    session = await auth.api.getSession({ headers });
    if (session) tokens = await readSessionTokens(context, session.session.token);
  } catch (error) {
    if (error instanceof SignInRequiredError) throw error;
    throw new AuthUnavailableError('The session could not be read', { cause: error });
  }
  if (!session) throw new SignInRequiredError();

  const sessionToken = session.session.token;
  // A session made before tokens were kept per session, or one that lost them
  if (!tokens) return endSession(context, sessionToken, 'The session has no tokens');
  if (isFresh(tokens)) return tokens.accessToken;

  const inFlight = renewals.get(sessionToken);
  if (inFlight) return inFlight;

  const renewal = renew(context, sessionToken, tokens)
    .catch((error: unknown) => {
      if (error instanceof SignInRequiredError || error instanceof AuthUnavailableError) throw error;
      // The renewed tokens could not be stored, say: not the user's doing either
      throw new AuthUnavailableError('The renewal could not be completed', { cause: error });
    })
    .finally(() => {
      renewals.delete(sessionToken);
    });
  renewals.set(sessionToken, renewal);
  return renewal;
}

/** Ends this session alone: the user's sessions elsewhere have tokens of their own */
async function endSession(context: AuthContext, sessionToken: string, reason: string): Promise<never> {
  try {
    await context.internalAdapter.deleteSession(sessionToken);
    await removeSessionTokens(context, sessionToken);
  } catch (error) {
    console.error('[Auth] Failed to end a session whose tokens are no use:', error);
  }
  throw new SignInRequiredError(reason);
}

async function renew(context: AuthContext, sessionToken: string, current: SessionTokens): Promise<string> {
  const rejected = () => endSession(context, sessionToken, 'Keycloak rejected the refresh token');

  const { refreshToken, refreshTokenExpiresAt } = current;
  if (!refreshToken || (refreshTokenExpiresAt && refreshTokenExpiresAt.getTime() <= Date.now())) {
    return rejected();
  }

  let response: Response;
  try {
    response = await fetch(keycloakUrls(config.keycloak.backchannelUrl).token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: config.keycloak.clientId,
        client_secret: config.keycloak.clientSecret,
      }),
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AuthUnavailableError('Keycloak could not be reached', { cause: error });
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (response.status === 400 && body.error === 'invalid_grant') {
      // Another replica may have renewed it a moment ago, and a realm that
      // rotates refresh tokens then rejects the one this request still holds.
      // Its write can come after the rejection, so wait for it
      const deadline = Date.now() + REFRESH_TIMEOUT_MS;
      for (;;) {
        const latest = await readSessionTokens(context, sessionToken);
        if (latest && isFresh(latest)) return latest.accessToken;
        if (!latest || Date.now() >= deadline) break;
        await new Promise((resolve) => setTimeout(resolve, REREAD_INTERVAL_MS));
      }
      return rejected();
    }
    // Anything else (a 5xx, throttling, a misconfigured client) is not the user's doing
    throw new AuthUnavailableError(
      `Keycloak answered the refresh with ${response.status} ${body.error ?? ''}`.trim()
    );
  }

  const tokens = (await response.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    refresh_expires_in?: number;
    id_token?: string;
  } | null;
  if (!tokens?.access_token) {
    throw new AuthUnavailableError('Keycloak answered the refresh without an access token');
  }

  const now = Date.now();
  await replaceSessionTokens(context, sessionToken, {
    ...current,
    accessToken: tokens.access_token,
    accessTokenExpiresAt: new Date(now + (tokens.expires_in ?? 300) * 1000),
    ...(tokens.refresh_token
      ? {
          refreshToken: tokens.refresh_token,
          // 0 means the refresh token does not expire
          refreshTokenExpiresAt: tokens.refresh_expires_in
            ? new Date(now + tokens.refresh_expires_in * 1000)
            : undefined,
        }
      : {}),
    ...(tokens.id_token ? { idToken: tokens.id_token } : {}),
  });
  return tokens.access_token;
}
