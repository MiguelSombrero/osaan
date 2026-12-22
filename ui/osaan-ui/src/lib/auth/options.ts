import type { BetterAuthOptions, SecondaryStorage } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { decryptOAuthToken } from 'better-auth/oauth2';
import { genericOAuth } from 'better-auth/plugins';
import type { Pool } from 'pg';
import { config } from '../config';
import { PROVIDER_ID } from './provider';
import {
  createSessionTokens,
  extendSessionTokens,
  readSessionTokens,
  removeSessionTokens,
  type AuthContext,
} from './session-tokens';

const SESSION_SECONDS = 24 * 60 * 60;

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

  // What a sign-in writes to the account, kept per request for the session it then makes. The
  // account never holds it: it has one row per user, shared by every browser.
  const signInTokens = new WeakMap<object, Record<string, unknown>>();
  const takeTokens = async (account: Record<string, unknown>, ctx: object | null | undefined) => {
    if (!ctx || !account.accessToken) return;
    signInTokens.set(ctx, { ...account });
    return {
      data: {
        accessToken: null,
        accessTokenExpiresAt: null,
        refreshToken: null,
        refreshTokenExpiresAt: null,
        idToken: null,
      },
    };
  };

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
      // Tokens are encrypted with the secret before they are stored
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
    // Each session has its own Keycloak tokens (session-tokens.ts), so that signing out of one
    // browser, or a refresh Keycloak rejects, leaves the others signed in
    databaseHooks: {
      account: {
        create: { before: takeTokens },
        update: { before: takeTokens },
      },
      session: {
        create: {
          after: async (session, ctx) => {
            const account = ctx ? signInTokens.get(ctx) : undefined;
            if (!ctx || !account) return;
            const context = ctx.context as unknown as AuthContext;
            const plain = async (token: unknown) =>
              typeof token === 'string' ? decryptOAuthToken(token, context) : undefined;
            await createSessionTokens(context, session, {
              accessToken: (await plain(account.accessToken))!,
              accessTokenExpiresAt: account.accessTokenExpiresAt as Date | undefined,
              refreshToken: await plain(account.refreshToken),
              idToken: account.idToken as string | undefined,
            });
          },
        },
        update: {
          // Using the app slides the session's expiry: the tokens' goes with it
          after: async (session, ctx) => {
            if (!ctx) return;
            await extendSessionTokens(ctx.context as unknown as AuthContext, session).catch((error: unknown) => {
              console.error('[Auth] Failed to extend the session tokens:', error);
            });
          },
        },
      },
    },
    hooks: {
      // Keycloak ends the session its ID token hint names, so the logout URL carries the one of
      // the session signing out. Its tokens go with it
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-out') return;
        const sessionToken = await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret);
        const context = ctx.context as unknown as AuthContext;
        let idToken: string | undefined;
        if (sessionToken) {
          try {
            idToken = (await readSessionTokens(context, sessionToken))?.idToken;
          } catch (error) {
            console.error('[Auth] Failed to read the session tokens at sign-out:', error);
          }
          await removeSessionTokens(context, sessionToken).catch((error: unknown) => {
            console.error('[Auth] Failed to remove the session tokens:', error);
          });
        }
        const returned = ctx.context.returned as { url?: string; redirect?: boolean } | undefined;
        if (!returned?.url) return;
        const url = new URL(returned.url);
        url.searchParams.delete('id_token_hint');
        if (idToken) url.searchParams.set('id_token_hint', idToken);
        if (returned.redirect) ctx.setHeader('Location', url.toString());
        return ctx.json({ ...returned, url: url.toString() });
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
