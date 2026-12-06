import { isKeycloakEnabled } from '../config';
import { ManagerAccessDeniedError } from './errors';
import { isManagerRole, realmRolesFromAccessToken } from './roles';
import { getAccessToken } from './tokens';

/** Get the same access token the BFF will send to the service. */
export async function requireManagerAccess(headers: Headers): Promise<string | null> {
  if (!isKeycloakEnabled) return null;

  const token = await getAccessToken(headers);
  if (!isManagerRole(realmRolesFromAccessToken(token))) {
    throw new ManagerAccessDeniedError();
  }
  return token;
}
