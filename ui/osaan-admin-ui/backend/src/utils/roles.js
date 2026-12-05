// The realm roles in an access token (the `access_token` of
// express-openid-connect's req.oidc.accessToken). The token came from
// Keycloak over the token endpoint, so its payload is read, not verified.
export function realmRoles(accessToken) {
  const token = accessToken?.access_token;
  if (!token) return [];
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return payload.realm_access?.roles ?? [];
  } catch (e) {
    console.error('Failed to decode token', e);
    return [];
  }
}
