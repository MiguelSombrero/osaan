import { ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';
import { SESSION_NAME } from './session.js';

// Keycloak will not renew these tokens again, so only signing in helps. Any
// other failure is not the user's doing and says nothing about the session.
const refused = err =>
  (err.status === 400 && err.error === 'invalid_grant') || err.code === 'ERR_SESSION_EXPIRED';

// Renews an expired access token. A refused renewal ends the session and throws
// a 401; one that could not be tried keeps it and throws a 503.
export async function renewAccessToken(req) {
  const accessToken = req.oidc?.accessToken;
  if (!accessToken?.isExpired?.()) return;

  if (req.oidc.refreshToken) {
    try {
      await accessToken.refresh();
      return;
    } catch (err) {
      if (!refused(err)) {
        console.error('[Token] Could not renew the access token:', err.message);
        throw new ServiceUnavailableError(
          'Authentication is temporarily unavailable, try again',
          req.originalUrl
        );
      }
      console.warn('[Token] Keycloak refused the refresh:', err.message);
    }
  }

  // The library deletes the stored session and the cookie of an unset session
  req[SESSION_NAME] = undefined;
  throw new UnauthorizedError('The session has expired: sign in again', req.originalUrl);
}

// Renews an expired access token before the call goes downstream
export async function tokenMiddleware(req, _res, next) {
  try {
    await renewAccessToken(req);
  } catch (err) {
    return next(err);
  }

  next();
}
