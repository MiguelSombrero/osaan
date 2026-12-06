import { headers } from 'next/headers';
import { getAccessToken } from './auth/tokens';
import { isKeycloakEnabled } from './config';

/**
 * Generic server-side API utility for authenticated requests to microservices.
 * With sign-in on, the bearer token is the signed-in user's Keycloak access
 * token, renewed when it has run out; no session or a rejected refresh throws
 * SignInRequiredError and an unavailable one AuthUnavailableError (see
 * `authFailureResponse`). A manager route supplies the same token it used
 * for its role check.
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

  const response = await fetch(`${serviceUrl}${endpoint}`, {
    ...requestOptions,
    headers: requestHeaders,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `API error: ${response.statusText}`);
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json();
}
