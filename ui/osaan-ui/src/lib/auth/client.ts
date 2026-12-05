'use client';

import { createAuthClient } from 'better-auth/react';

/**
 * The browser's side of Better Auth: the session, sign-in through Keycloak and
 * sign-out. It talks to the app's own origin and never sees a Keycloak token.
 */
export const authClient = createAuthClient();
