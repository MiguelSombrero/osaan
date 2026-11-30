import { useQuery } from '@tanstack/react-query';
import { customFetch } from '@/api/fetcher';

const AUTH_QUERY_KEY = ['auth', 'me'] as const;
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
  return useQuery<AuthState>({
    queryKey: AUTH_QUERY_KEY,
    // The admin backend's own endpoint, not in skill-catalog-service's specs
    queryFn: ({ signal }) => customFetch<AuthState>('/user', { signal }),
    staleTime: 30_000,
  });
}

export function useHasRole(role: string): boolean {
  const { data } = useAuth();
  return data?.roles?.includes(role) ?? false;
}

export { AUTH_QUERY_KEY };
