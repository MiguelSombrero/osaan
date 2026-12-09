import { decryptOAuthToken, setTokenUtil } from 'better-auth/oauth2';
import { config } from '../config';
import { getAuth, type Auth } from './index';
import { AuthUnavailableError, SignInRequiredError } from './errors';
import { keycloakUrls } from './options';
import { PROVIDER_ID } from './provider';

// An access token about to run out is renewed first, so that it is still good
// when the service it is sent to checks it
const RENEW_BEFORE_MS = 30_000;
const REFRESH_TIMEOUT_MS = 5_000;
const REREAD_INTERVAL_MS = 100;

type AuthContext = Parameters<typeof decryptOAuthToken>[1];
type Account = Awaited<ReturnType<AuthContext['internalAdapter']['findAccounts']>>[number];

/** Renewals in progress in this process, by account: concurrent requests share one */
const renewals = new Map<string, Promise<string>>();

function isFresh(account: Account): boolean {
  return (
    !!account.accessToken &&
    !!account.accessTokenExpiresAt &&
    new Date(account.accessTokenExpiresAt).getTime() - Date.now() > RENEW_BEFORE_MS
  );
}

/**
 * A Keycloak access token for the signed-in user, to send to a service. It
 * stays on the server: it is read from PostgreSQL, renewed with the refresh
 * token when it has run out, and never put in a response to the browser.
 *
 * @throws SignInRequiredError when there is no session, or Keycloak rejected the
 *   refresh grant (the session is ended)
 * @throws AuthUnavailableError when the session or the renewal could not be
 *   checked right now (the session is kept)
 */
export async function getAccessToken(headers: Headers): Promise<string> {
  let auth: Auth;
  let context: AuthContext;
  let session: Awaited<ReturnType<Auth['api']['getSession']>>;
  let account: Account | undefined;
  try {
    auth = await getAuth();
    context = (await auth.$context) as unknown as AuthContext;
    session = await auth.api.getSession({ headers });
    if (session) {
      const accounts = await context.internalAdapter.findAccounts(session.user.id);
      account = accounts.find((candidate) => candidate.providerId === PROVIDER_ID);
    }
  } catch (error) {
    throw new AuthUnavailableError('The session could not be read', { cause: error });
  }
  if (!session || !account) throw new SignInRequiredError();

  if (isFresh(account)) return decrypt(account.accessToken!, context);

  const inFlight = renewals.get(account.id);
  if (inFlight) return inFlight;

  const renewal = renew(context, account, session.session.token)
    .catch((error: unknown) => {
      if (error instanceof SignInRequiredError || error instanceof AuthUnavailableError) throw error;
      // The renewed tokens could not be stored, say: not the user's doing either
      throw new AuthUnavailableError('The renewal could not be completed', { cause: error });
    })
    .finally(() => {
      renewals.delete(account.id);
    });
  renewals.set(account.id, renewal);
  return renewal;
}

async function decrypt(token: string, context: AuthContext): Promise<string> {
  try {
    return await decryptOAuthToken(token, context);
  } catch {
    // Stored with another secret: the tokens are no use, so sign in again
    throw new SignInRequiredError('The stored tokens cannot be read');
  }
}

async function renew(context: AuthContext, account: Account, sessionToken: string): Promise<string> {
  const rejected = async (): Promise<never> => {
    await context.internalAdapter.deleteSession(sessionToken).catch((error: unknown) => {
      console.error('[Auth] Failed to end the session after a rejected refresh:', error);
    });
    throw new SignInRequiredError('Keycloak rejected the refresh token');
  };

  if (
    !account.refreshToken ||
    (account.refreshTokenExpiresAt && new Date(account.refreshTokenExpiresAt).getTime() <= Date.now())
  ) {
    return rejected();
  }
  const refreshToken = await decrypt(account.refreshToken, context);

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
        const current = (await context.internalAdapter.findAccounts(account.userId)).find(
          (candidate) => candidate.id === account.id
        );
        if (current && isFresh(current)) return decrypt(current.accessToken!, context);
        if (!current || Date.now() >= deadline) break;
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
  await context.internalAdapter.updateAccount(account.id, {
    accessToken: await setTokenUtil(tokens.access_token, context),
    accessTokenExpiresAt: new Date(now + (tokens.expires_in ?? 300) * 1000),
    ...(tokens.refresh_token
      ? {
          refreshToken: await setTokenUtil(tokens.refresh_token, context),
          // 0 means the refresh token does not expire
          refreshTokenExpiresAt: tokens.refresh_expires_in
            ? new Date(now + tokens.refresh_expires_in * 1000)
            : null,
        }
      : {}),
    ...(tokens.id_token ? { idToken: tokens.id_token } : {}),
  });
  return tokens.access_token;
}
