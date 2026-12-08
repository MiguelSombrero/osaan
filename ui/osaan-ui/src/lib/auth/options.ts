import type { BetterAuthOptions, SecondaryStorage } from 'better-auth';
import { genericOAuth } from 'better-auth/plugins';
import type { Pool } from 'pg';
import { config } from '../config';
import { PROVIDER_ID } from './provider';

export const SESSION_SECONDS = 24 * 60 * 60;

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
    // Better Auth's own limits, on in every environment: three sign-in requests
    // per ten seconds and a hundred of any other per client address, counted in
    // Valkey, when there is one, so the replicas share them. The address comes
    // from X-Forwarded-For, which any client can set, so it is the last one that
    // is not a proxy of the mesh (config.auth.trustedProxies); what the client
    // wrote before it is ignored.
    rateLimit: { enabled: true },
    ...(config.auth.trustedProxies.length > 0
      ? { advanced: { ipAddress: { trustedProxies: [...config.auth.trustedProxies] } } }
      : {}),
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
