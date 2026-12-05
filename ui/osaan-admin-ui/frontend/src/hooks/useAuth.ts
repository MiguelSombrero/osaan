import { useQuery } from '@tanstack/react-query';
import type { ApiError } from '@/api/errors';
import { customFetch } from '@/api/fetcher';

const AUTH_QUERY_KEY = ['auth', 'me'] as const;
export const ADMIN_ROLE = 'ADMIN';
const LOGIN_ENDPOINT = '/api/login';
const LOGOUT_ENDPOINT = '/api/logout';

export interface UserProfile {
  name: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
}

export interface AuthState {
  authenticated: boolean;
  user?: UserProfile;
  roles?: string[];
  authDisabled?: boolean;
}

export function login() {
  window.location.assign(LOGIN_ENDPOINT);
}

export function logout() {
  window.location.assign(LOGOUT_ENDPOINT);
}

export function useAuth() {
  return useQuery<AuthState, ApiError>({
    queryKey: AUTH_QUERY_KEY,
    // The admin backend's own endpoint, not in skill-catalog-service's specs
    queryFn: ({ signal }) => customFetch<AuthState>('/user', { signal }),
    staleTime: 30_000,
  });
}

/** Whether the user may use the admin UI: an admin, or anyone when sign-in is off (local development). */
export function useIsAdmin(): boolean {
  const { data } = useAuth();
  return !!data?.authDisabled || (data?.roles?.includes(ADMIN_ROLE) ?? false);
}

export { AUTH_QUERY_KEY };
