'use client';

import { authClient } from '@/lib/auth/client';
import { PROVIDER_ID } from '@/lib/auth/provider';
import { setSigningOut } from '@/lib/auth/redirect';
import { isManagerRole } from '@/lib/auth/roles';

export interface AppSession {
  status: 'loading' | 'authenticated' | 'unauthenticated';
  isLoading: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  isManager: boolean;
  signIn: (callbackUrl?: string) => void;
  signOut: () => void;
}

export function useAppSession(): AppSession {
  const { data, isPending } = authClient.useSession();

  const status = isPending ? 'loading' : data ? 'authenticated' : 'unauthenticated';

  return {
    status,
    isLoading: isPending,
    isAuthenticated: status === 'authenticated',
    userId: data?.user.id ?? null,
    userName: data?.user.name ?? null,
    userEmail: data?.user.email ?? null,
    isManager: isManagerRole(data?.session.roles),
    signIn: (callbackUrl = '/competences') => {
      void authClient.signIn.social({ provider: PROVIDER_ID, callbackURL: callbackUrl });
    },
    // Ends the app session, then Keycloak's, and Keycloak returns the browser to the app
    signOut: () => {
      setSigningOut(true);
      void authClient.signOut().then(({ error }) => {
        // Not signed out after all: the page must be able to send the user to sign in again
        if (error) setSigningOut(false);
      });
    },
  };
}
