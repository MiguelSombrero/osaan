import { NextResponse } from 'next/server';
import { AuthUnavailableError, SignInRequiredError } from './errors';

/**
 * The response for an authentication failure in a route handler, or null for
 * any other error. A missing or rejected session is a 401 with the same body
 * the route guard sends. A session that could not be checked right now is a
 * 503 the client may retry: the session is still there.
 */
export function authFailureResponse(error: unknown): NextResponse | null {
  if (error instanceof SignInRequiredError) {
    return NextResponse.json(
      { error: 'Unauthorized', message: 'Authentication required' },
      { status: 401 }
    );
  }
  if (error instanceof AuthUnavailableError) {
    return NextResponse.json(
      { error: 'ServiceUnavailable', message: 'Authentication is temporarily unavailable, try again' },
      { status: 503, headers: { 'Retry-After': '5' } }
    );
  }
  return null;
}
