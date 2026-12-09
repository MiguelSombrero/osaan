import type { NextResponse } from 'next/server';
import { authUnavailableResponse, problemResponse, signInRequiredResponse } from '../problem';
import { AuthUnavailableError, ManagerAccessDeniedError, SignInRequiredError } from './errors';

/**
 * The response for an authentication failure in a route handler, or null for
 * any other error. A missing or rejected session is a 401 with the same body
 * the route guard sends. A session that could not be checked right now is a
 * 503 the client may retry. A manager-only resource is hidden with a 404.
 * All three are `application/problem+json`.
 */
export function authFailureResponse(error: unknown): NextResponse | null {
  if (error instanceof SignInRequiredError) return signInRequiredResponse();
  if (error instanceof AuthUnavailableError) {
    console.error('[Auth] The session could not be checked or renewed:', error);
    return authUnavailableResponse();
  }
  if (error instanceof ManagerAccessDeniedError) {
    return problemResponse(404, { title: 'Not Found' });
  }
  return null;
}
