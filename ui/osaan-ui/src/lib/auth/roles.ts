/**
 * The realm roles in a Keycloak access token. They are only in the access
 * token. The BFF reads the token it obtained from Keycloak over TLS, and the
 * services independently verify the token and enforce the same roles.
 */
export function realmRolesFromAccessToken(accessToken: string | undefined | null): string[] {
  if (!accessToken) return [];
  try {
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1], 'base64url').toString()
    ) as { realm_access?: { roles?: unknown } };
    const roles = payload.realm_access?.roles;
    return Array.isArray(roles) ? roles.filter((role): role is string => typeof role === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether the user may find talent and subscribe to skills */
export function isManagerRole(roles: readonly string[] | undefined | null): boolean {
  return roles?.some((role) => role === 'MANAGER' || role === 'ADMIN') ?? false;
}
