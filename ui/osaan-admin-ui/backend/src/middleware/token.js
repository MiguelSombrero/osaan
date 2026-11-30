import { UnauthorizedError } from '../utils/errors.js';

// Refreshes an expired access token before the call goes downstream. When
// Keycloak refuses the refresh, the session can no longer call the API.
export async function tokenMiddleware(req, _res, next) {
  const accessToken = req.oidc?.accessToken;

  try {
    if (accessToken?.isExpired?.()) {
      await accessToken.refresh();
    }
  } catch (err) {
    console.error('[TokenMiddleware] Token refresh failed:', err.message);
    return next(new UnauthorizedError('The session has expired: sign in again', req.originalUrl));
  }

  next();
}
