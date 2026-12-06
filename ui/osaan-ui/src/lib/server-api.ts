import { headers } from 'next/headers';
import { getAccessToken } from './auth/tokens';
import { config, isKeycloakEnabled } from './config';
import { UpstreamError, UpstreamUnavailableError } from './upstream-errors';

/**
 * Generic server-side API utility for authenticated requests to microservices.
 * With sign-in on, the bearer token is the signed-in user's Keycloak access
 * token, renewed when it has run out; no session or a rejected refresh throws
 * SignInRequiredError and an unavailable one AuthUnavailableError (see
 * `authFailureResponse`). A manager route supplies the same token it used
 * for its role check. A service that answers non-2xx raises UpstreamError with
 * its status and ProblemDetail; one that cannot be reached, or takes longer than
 * `SERVICE_REQUEST_TIMEOUT_MS` (5 s unless set), raises UpstreamUnavailableError (see `handleRoute`).
 */
export async function fetchWithAuth<T>(
  serviceUrl: string,
  endpoint: string,
  options?: RequestInit & { accessToken?: string | null }
): Promise<T> {
  const { accessToken, ...requestOptions } = options ?? {};
  const token = accessToken === undefined
    ? (isKeycloakEnabled ? await getAccessToken(await headers()) : null)
    : accessToken;

  const requestHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  if (requestOptions.headers) {
    Object.entries(requestOptions.headers).forEach(([key, value]) => {
      if (typeof value === 'string') {
        requestHeaders[key] = value;
      }
    });
  }

  try {
    const response = await fetch(`${serviceUrl}${endpoint}`, {
      signal: AbortSignal.timeout(config.serviceRequestTimeoutMs),
      ...requestOptions,
      headers: requestHeaders,
    });

    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new UpstreamError(response.status, problem && typeof problem === 'object' ? problem : {});
    }

    if (response.status === 204) {
      return undefined as unknown as T;
    }

    return await response.json();
  } catch (error) {
    // The service answered, or it did not (unreachable, connection broken, timed out, unreadable body)
    if (error instanceof UpstreamError) throw error;
    throw new UpstreamUnavailableError(error);
  }
}
