import type { BetterAuthOptions, SecondaryStorage } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins';
import type { Pool } from 'pg';
import { config } from '../config';
import { PROVIDER_ID } from './provider';

const SESSION_SECONDS = 24 * 60 * 60;

const logoutHintKey = (sessionToken: string) => `logout-hint:${sessionToken}`;

interface KeycloakUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
}

/**
 * Keycloak's own endpoints that the server calls, which every realm has at these
 * paths. The browser's endpoints come from discovery, which names the public
 * ones even when it is read through the back channel.
 */
export const keycloakUrls = (realmUrl: string) => ({
  discovery: `${realmUrl}/.well-known/openid-configuration`,
  token: `${realmUrl}/protocol/openid-connect/token`,
  userInfo: `${realmUrl}/protocol/openid-connect/userinfo`,
});

/**
 * The Better Auth settings, apart from the stores they are given. Sign-in goes
 * through Keycloak only. Better Auth is the browser's session and the keeper of
 * the Keycloak tokens, which stay on the server.
 */
export function createAuthOptions(
  pool: Pool,
  secondaryStorage?: SecondaryStorage
) {
  const { backchannelUrl, clientId, clientSecret } = config.keycloak;
  const urls = keycloakUrls(backchannelUrl);

  return {
    appName: 'Osaan',
    telemetry: { enabled: false },
    baseURL: config.auth.url,
    secret: config.auth.secret || undefined,
    database: pool,
    // Sessions live in Valkey when it is configured, and in PostgreSQL otherwise
    ...(secondaryStorage ? { secondaryStorage } : {}),
    session: {
      expiresIn: SESSION_SECONDS,
      // Using the app slides the expiry, at most once an hour
      updateAge: 60 * 60,
    },
    account: {
      // The refresh and access tokens are encrypted with the secret in PostgreSQL
      encryptOAuthTokens: true,
      // The sign-in state travels in a cookie, so starting a sign-in needs no Valkey
      storeStateStrategy: 'cookie',
    },
    // Counted in Valkey when there is one, so replicas share them. The client address is the last
    // X-Forwarded-For entry that is not a mesh proxy (config.auth.trustedProxies): clients can set the rest.
    rateLimit: { enabled: true },
    ...(config.auth.trustedProxies.length > 0
      ? { advanced: { ipAddress: { trustedProxies: [...config.auth.trustedProxies] } } }
      : {}),
    // Keycloak ends the session its logout hint names, and the account holds one ID token per
    // user: the latest sign-in's. So each session's ID token is kept beside it, in the store for
    // short-lived values (Valkey when there is one, with its expiry), and sign-out puts it back
    // in the account before Better Auth builds the logout URL.
    databaseHooks: {
      // Better Auth reads `refresh_token_expires_in`, Keycloak sends `refresh_expires_in`: a sign-in
      // would keep the previous refresh token's expiry, and `tokens.ts` end the session on it
      account: {
        update: {
          before: async (account) => {
            if (account.refreshToken && account.refreshTokenExpiresAt === undefined) {
              return { data: { refreshTokenExpiresAt: null } };
            }
          },
        },
      },
      session: {
        create: {
          // The account holds this sign-in's tokens already: the callback updated it a moment ago
          after: async (session, ctx) => {
            const accounts = await ctx?.context.internalAdapter.findAccounts(session.userId);
            const idToken = accounts?.find((account) => account.providerId === PROVIDER_ID)?.idToken;
            if (!idToken) return;
            await ctx?.context.internalAdapter.createVerificationValue({
              identifier: logoutHintKey(session.token),
              value: idToken,
              // A session kept alive past this falls back to the account's ID token
              expiresAt: session.expiresAt,
            });
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-out') return;
        const token = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
        if (!token) return;
        const { internalAdapter } = ctx.context;
        const hint = await internalAdapter.findVerificationValue(logoutHintKey(token));
        if (!hint) return;
        const session = await internalAdapter.findSession(token);
        const accounts = session ? await internalAdapter.findAccounts(session.user.id) : [];
        const account = accounts.find((candidate) => candidate.providerId === PROVIDER_ID);
        if (account) await internalAdapter.updateAccount(account.id, { idToken: hint.value });
        await internalAdapter.deleteVerificationByIdentifier(logoutHintKey(token));
      }),
    },
    onAPIError: { errorURL: '/auth/error' },
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: PROVIDER_ID,
            clientId,
            clientSecret,
            discoveryUrl: urls.discovery,
            scopes: ['openid', 'profile', 'email'],
            // The realm's post-logout redirect URIs allow the app's origin
            postLogoutRedirectURI: '/',
            // Keycloak sends expires_in; this only covers a response without it
            accessTokenExpiresIn: 300,
            overrideUserInfo: true,
            getUserInfo: async (tokens) => {
              const response = await fetch(urls.userInfo, {
                headers: { Authorization: `Bearer ${tokens.accessToken}` },
              });
              if (!response.ok) return null;
              const profile = (await response.json()) as KeycloakUserInfo;
              return {
                id: profile.sub,
                sub: profile.sub,
                email: profile.email,
                emailVerified: profile.email_verified ?? false,
                name: profile.name ?? profile.preferred_username,
              };
            },
          },
        ],
      }),
    ],
  } satisfies BetterAuthOptions;
}
