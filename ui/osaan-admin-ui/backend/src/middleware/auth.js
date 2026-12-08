import { auth } from 'express-openid-connect';
import { appConfig, isKeycloakEnabled } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';
import { createSession } from './session.js';

// A signed-out API call answers 401 problem+json, not a redirect to Keycloak:
// the SPA cannot follow a cross-origin redirect from an XHR, and signs in
// through /api/login itself
function requireSignIn(req, _res, next) {
  if (req.oidc?.isAuthenticated()) return next();
  next(new UnauthorizedError('Sign in to use the API', req.originalUrl));
}

export const authMiddleware = isKeycloakEnabled ? requireSignIn : (_req, _res, next) => next();

// What the library discovers the realm from. Given the issuer, it requires the
// document to name the very address it was read from, which a back channel
// cannot; given the document's own URL it takes the issuer from the document,
// verifies ID tokens against that, and calls the endpoints the document lists.
const discoveryUrl = ({ issuerBaseUrl, backchannelUrl }) =>
  backchannelUrl ? `${backchannelUrl}/.well-known/openid-configuration` : issuerBaseUrl;

export function setupAuth(app) {
  if (!isKeycloakEnabled) {
    console.log('[Auth] Keycloak disabled');
    return;
  }

  const { keycloak, baseUrl } = appConfig;
  const { store, secret, cookie } = createSession();

  const config = {
    authRequired: false,
    routes: { login: false, logout: false },
    auth0Logout: false,
    idpLogout: true,
    issuerBaseURL: discoveryUrl(keycloak),
    baseURL: baseUrl,
    secret,
    clientID: keycloak.clientId,
    clientSecret: keycloak.clientSecret,
    authorizationParams: {
      response_type: 'code',
      scope: 'openid profile email',
    },
    session: {
      name: 'osaan.sid',
      ...(store && { store }),
      rolling: true,
      cookie,
    },
  };

  app.set('trust proxy', 1);
  app.use(auth(config));

  console.log('[Auth] Keycloak enabled');
}
