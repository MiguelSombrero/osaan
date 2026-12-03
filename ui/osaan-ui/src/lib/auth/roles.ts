const MANAGER_ROLES = ['manager', 'osaan_manager'];

/**
 * The realm roles in a Keycloak access token. They are only in the access
 * token, not the ID token or the user info. The token comes straight from
 * Keycloak's token endpoint over TLS and is not verified here: the roles only
 * shape the navigation, and the services check the token for real.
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
  return (roles ?? []).some((role) => MANAGER_ROLES.includes(role.toLowerCase()));
}
