'use client';

import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';

/**
 * The browser's side of Better Auth: the session (who is signed in, their
 * realm roles), sign-in through Keycloak and sign-out. It talks to `/api/auth`
 * on the app's own origin and never sees a Keycloak token.
 */
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ session: { roles: { type: 'string[]', required: false } } })],
});
