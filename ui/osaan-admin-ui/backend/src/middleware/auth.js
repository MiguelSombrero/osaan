import { auth } from 'express-openid-connect';
import pkg from 'express-openid-connect';
import { appConfig, isKeycloakEnabled } from '../config/env.js';
import { createSession } from './session.js';

const { requiresAuth } = pkg;

export const authMiddleware = isKeycloakEnabled ? requiresAuth() : (_req, _res, next) => next();

export function setupAuth(app) {
  if (!isKeycloakEnabled) {
    console.log('[Auth] Keycloak disabled');
    return;
  }

  const { keycloak, baseUrl } = appConfig;
  const { sessionMiddleware, store, secret, cookie } = createSession();

  const config = {
    authRequired: false,
    auth0Logout: false,
    idpLogout: true,
    issuerBaseURL: keycloak.issuerBaseUrl,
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
  if (sessionMiddleware) app.use(sessionMiddleware);
  app.use(auth(config));

  console.log('[Auth] Keycloak enabled');
}
