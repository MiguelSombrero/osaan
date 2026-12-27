'use client';

import { createContext, useContext } from 'react';
import { authClient } from '@/lib/auth/client';
import { PROVIDER_ID } from '@/lib/auth/provider';
import { setSigningOut } from '@/lib/auth/redirect';

export const SessionFailure = createContext<(action: 'signIn' | 'signOut' | null) => void>(() => {});

export interface AppSession {
  status: 'unavailable' | 'loading' | 'authenticated' | 'unauthenticated';
  isLoading: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  signIn: (callbackUrl?: string) => void;
  signOut: () => void;
}

export function useAppSession(): AppSession {
  const report = useContext(SessionFailure);
  const { data, isPending, error } = authClient.useSession();

  async function run(action: 'signIn' | 'signOut', request: () => Promise<{ error: unknown }>) {
    report(null);
    try {
      if (!(await request())?.error) return;
    } catch {
      // A network failure has no response.
    }
    if (action === 'signOut') setSigningOut(false);
    report(action);
  }

  const status = error && error.status !== 401 ? 'unavailable' : isPending ? 'loading' : data ? 'authenticated' : 'unauthenticated';

  return {
    status,
    isLoading: isPending,
    isAuthenticated: status === 'authenticated',
    userId: data?.user.id ?? null,
    userName: data?.user.name ?? null,
    userEmail: data?.user.email ?? null,
    signIn: (callbackUrl = '/') => {
      void run('signIn', () => authClient.signIn.social({ provider: PROVIDER_ID, callbackURL: callbackUrl }));
    },
    // Ends the app session, then Keycloak's, and Keycloak returns the browser to the app
    signOut: () => {
      setSigningOut(true);
      void run('signOut', () => authClient.signOut());
    },
  };
}
