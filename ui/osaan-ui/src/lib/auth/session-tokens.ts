import { decryptOAuthToken, setTokenUtil } from 'better-auth/oauth2';
import { SignInRequiredError } from './errors';

// The Keycloak tokens of one sign-in, kept beside its session in Better Auth's store for
// expiring values: Valkey when there is one, PostgreSQL otherwise. They are not fields of the
// session itself, as Better Auth sends those to the browser, and the account has one set per
// user, which a sign-in in another browser would replace.

export type AuthContext = Parameters<typeof decryptOAuthToken>[1];

export interface SessionTokens {
  accessToken: string;
  accessTokenExpiresAt?: Date;
  refreshToken?: string;
  refreshTokenExpiresAt?: Date;
  idToken?: string;
}

const identifier = (sessionToken: string) => `session-tokens:${sessionToken}`;

const encrypt = async (token: string | null | undefined, context: AuthContext) =>
  token ? ((await setTokenUtil(token, context)) ?? undefined) : undefined;

async function decrypt(token: string, context: AuthContext): Promise<string> {
  try {
    return await decryptOAuthToken(token, context);
  } catch {
    // Stored with another secret: the tokens are no use, so sign in again
    throw new SignInRequiredError('The stored tokens cannot be read');
  }
}

/** The plain tokens encrypted as one value of the store, the ID token too: it names the user */
async function serialize(tokens: SessionTokens, context: AuthContext): Promise<string> {
  return JSON.stringify({
    ...tokens,
    accessToken: await encrypt(tokens.accessToken, context),
    refreshToken: await encrypt(tokens.refreshToken, context),
    idToken: await encrypt(tokens.idToken, context),
  });
}

export async function createSessionTokens(
  context: AuthContext,
  session: { token: string; expiresAt: Date },
  tokens: SessionTokens
): Promise<void> {
  await context.internalAdapter.createVerificationValue({
    identifier: identifier(session.token),
    value: await serialize(tokens, context),
    expiresAt: session.expiresAt,
  });
}

/** The session's tokens in plain text, or null when it has none */
export async function readSessionTokens(
  context: AuthContext,
  sessionToken: string
): Promise<SessionTokens | null> {
  const stored = await context.internalAdapter.findVerificationValue(identifier(sessionToken));
  // PostgreSQL removes expired rows later
  if (!stored || new Date(stored.expiresAt).getTime() <= Date.now()) return null;
  const tokens = JSON.parse(stored.value) as Record<keyof SessionTokens, string | undefined>;
  return {
    accessToken: await decrypt(tokens.accessToken!, context),
    accessTokenExpiresAt: tokens.accessTokenExpiresAt ? new Date(tokens.accessTokenExpiresAt) : undefined,
    refreshToken: tokens.refreshToken ? await decrypt(tokens.refreshToken, context) : undefined,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt ? new Date(tokens.refreshTokenExpiresAt) : undefined,
    idToken: tokens.idToken ? await decrypt(tokens.idToken, context) : undefined,
  };
}

/** Stores renewed tokens. A session that has ended meanwhile gets none back */
export async function replaceSessionTokens(
  context: AuthContext,
  sessionToken: string,
  tokens: SessionTokens
): Promise<void> {
  const value = await serialize(tokens, context);
  await context.internalAdapter.updateVerificationByIdentifier(identifier(sessionToken), { value });
  // A sign-out can fall between the store's read and its write of the line above
  if (!(await context.internalAdapter.findSession(sessionToken))) {
    await removeSessionTokens(context, sessionToken);
  }
}

/** Keeps the tokens as long as a session whose expiry has moved */
export async function extendSessionTokens(
  context: AuthContext,
  session: { token: string; expiresAt: Date }
): Promise<void> {
  await context.internalAdapter.updateVerificationByIdentifier(identifier(session.token), {
    expiresAt: session.expiresAt,
  });
}

export async function removeSessionTokens(context: AuthContext, sessionToken: string): Promise<void> {
  await context.internalAdapter.deleteVerificationByIdentifier(identifier(sessionToken));
}
