import express from 'express';
import { appConfig } from '../config/env.js';
import { renewAccessToken } from '../middleware/token.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { realmRoles } from '../utils/roles.js';

const router = express.Router();

router.get('/login', (_req, res) => {
  // Starts a Keycloak authorization, so server.js rate limits this router
  if (!appConfig.keycloak.enabled) {
    return res.status(404).json({ error: 'Login disabled' });
  }
  return res.oidc?.login({ returnTo: appConfig.loginRedirectUrl });
});

router.get('/logout', (_req, res) => {
  if (!appConfig.keycloak.enabled) {
    return res.status(200).json({ message: 'Logout noop (auth disabled)' });
  }
  return res.oidc?.logout({ returnTo: appConfig.logoutRedirectUrl });
});

router.get(
  '/user',
  asyncHandler(async (req, res) => {
    if (!appConfig.keycloak.enabled) {
      return res.status(200).json({ authenticated: false, user: null, authDisabled: true });
    }

    // isAuthenticated() only looks at the ID token's claims. A session whose
    // tokens can no longer be renewed is signed out: every API call would be 401.
    if (!req.oidc?.isAuthenticated?.()) return res.status(200).json({ authenticated: false });
    try {
      await renewAccessToken(req);
    } catch (err) {
      console.error('[User] Token refresh failed:', err.message);
      return res.status(200).json({ authenticated: false });
    }

    const userInfo = req.oidc.user || {};
    const user = {
      name: userInfo.name,
      email: userInfo.email,
      username: userInfo.preferred_username,
      firstName: userInfo.given_name,
      lastName: userInfo.family_name,
    };

    res.json({ authenticated: true, user, roles: realmRoles(req.oidc.accessToken) });
  })
);

export default router;
