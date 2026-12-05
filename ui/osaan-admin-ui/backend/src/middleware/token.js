import { UnauthorizedError } from '../utils/errors.js';

// Renews an expired access token. Rejects when Keycloak refuses the refresh:
// the session can then no longer call the API.
export async function renewAccessToken(req) {
  const accessToken = req.oidc?.accessToken;
  if (accessToken?.isExpired?.()) {
    await accessToken.refresh();
  }
}

// Renews an expired access token before the call goes downstream; a session
// whose tokens cannot be renewed answers 401.
export async function tokenMiddleware(req, _res, next) {
  try {
    await renewAccessToken(req);
  } catch (err) {
    console.error('[TokenMiddleware] Token refresh failed:', err.message);
    return next(new UnauthorizedError('The session has expired: sign in again', req.originalUrl));
  }

  next();
}
