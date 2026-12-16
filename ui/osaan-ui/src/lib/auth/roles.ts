function claimsOf(accessToken: string | undefined | null): { sub?: unknown; realm_access?: { roles?: unknown } } {
  if (!accessToken) return {};
  try {
    return JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString());
  } catch {
    return {};
  }
}

/**
 * The realm roles in a Keycloak access token. They are only in the access
 * token. The BFF reads the token it obtained from Keycloak over TLS, and the
 * services independently verify the token and enforce the same roles.
 */
export function realmRolesFromAccessToken(accessToken: string | undefined | null): string[] {
  const roles = claimsOf(accessToken).realm_access?.roles;
  return Array.isArray(roles) ? roles.filter((role): role is string => typeof role === 'string') : [];
}

/** The Keycloak user id in an access token: what `employee-service` calls the keycloakId */
export function subjectFromAccessToken(accessToken: string | undefined | null): string | null {
  const { sub } = claimsOf(accessToken);
  return typeof sub === 'string' && sub !== '' ? sub : null;
}

/** The roles Osaan gives meaning to, in the order a person is shown them */
export const APP_ROLES = ['ADMIN', 'MANAGER', 'USER'] as const;
export type AppRole = (typeof APP_ROLES)[number];

/** The app's roles among a token's realm roles, leaving Keycloak's own (`offline_access`, ...) out */
export function appRolesFromAccessToken(accessToken: string | undefined | null): AppRole[] {
  const held = realmRolesFromAccessToken(accessToken);
  return APP_ROLES.filter((role) => held.includes(role));
}

/** Whether the user may find talent and subscribe to skills */
export function isManagerRole(roles: readonly string[] | undefined | null): boolean {
  return roles?.some((role) => role === 'MANAGER' || role === 'ADMIN') ?? false;
}
