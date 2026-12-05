import { DefaultOptions, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { login } from '@/hooks/useAuth';
import { ApiError, retryUnlessClientError } from './errors';

// A 401 from any API call means the session can no longer call the API
// (the backend's tokens expired and could not be renewed): sign in again.
function signInOnUnauthorized(error: unknown) {
  if (error instanceof ApiError && error.status === 401) login();
}

/** The app's query client; tests pass their own defaults (no retries, no caching). */
export function createQueryClient(
  defaultOptions: DefaultOptions = { queries: { retry: retryUnlessClientError } }
) {
  return new QueryClient({
    queryCache: new QueryCache({ onError: signInOnUnauthorized }),
    mutationCache: new MutationCache({ onError: signInOnUnauthorized }),
    defaultOptions,
  });
}
