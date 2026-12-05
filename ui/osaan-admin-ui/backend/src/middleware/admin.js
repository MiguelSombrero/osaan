import { isKeycloakEnabled } from '../config/env.js';
import { NotFoundError } from '../utils/errors.js';
import { realmRoles } from '../utils/roles.js';

export const ADMIN_ROLE = 'ADMIN';

// Only an admin may use the API: anyone else gets the 404 an unknown route
// gets, so a user without the role cannot tell the API exists. Runs after
// tokenMiddleware, so the roles come from a token that is still valid.
function requireAdmin(req, _res, next) {
  if (realmRoles(req.oidc?.accessToken).includes(ADMIN_ROLE)) return next();
  next(new NotFoundError('No such resource', req.originalUrl));
}

export const adminMiddleware = isKeycloakEnabled ? requireAdmin : (_req, _res, next) => next();
