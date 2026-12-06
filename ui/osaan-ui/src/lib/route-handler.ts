import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authFailureResponse } from './auth/api-errors';
import { problemResponse, signInRequiredResponse } from './problem';
import { UpstreamError, UpstreamUnavailableError } from './upstream-errors';

/** Request input a route rejects; `handleRoute` answers it with a 400 problem. */
export class RequestValidationError extends Error {
  constructor(public readonly error: z.ZodError) {
    super('Validation failed');
    this.name = 'RequestValidationError';
  }
}

/** Parses a route's input with a (generated or adapted) schema, or fails the request with a 400. */
export function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new RequestValidationError(parsed.error);
  return parsed.data;
}

/**
 * The answer for any failure inside a route, always `application/problem+json` with the real status:
 * - invalid input, and a 4xx the service answered: that status;
 * - no session or a token the service rejected: the 401 that sends the browser to sign in;
 * - a 5xx from a service: 502; no answer from it, or a session that could not be checked: a
 *   retryable 503. What the service said stays in the log, not in the answer;
 * - anything else is the route's own bug: 500.
 */
function failureResponse(error: unknown, label: string): NextResponse {
  if (error instanceof RequestValidationError) {
    return problemResponse(400, { title: 'Validation failed', errors: z.flattenError(error.error) });
  }
  const authFailure = authFailureResponse(error);
  if (authFailure) return authFailure;

  if (error instanceof UpstreamError) {
    if (error.status === 401) return signInRequiredResponse();
    if (error.status < 500) {
      return problemResponse(error.status, { title: error.problem.title, detail: error.problem.detail });
    }
    console.error(`[BFF] ${label}: service answered ${error.status}`, error.problem);
    return problemResponse(502, { detail: 'The service failed to answer the request' });
  }
  if (error instanceof UpstreamUnavailableError) {
    console.error(`[BFF] ${label}: service unavailable`, error.cause);
    return problemResponse(503, { detail: 'The service is not answering, try again', headers: { 'Retry-After': '5' } });
  }

  console.error(`[BFF] ${label}:`, error);
  return problemResponse(500, { detail: 'An unexpected error occurred' });
}

/**
 * Runs a route handler's body (validation, upstream call, response) and turns whatever it throws into
 * the failure response above. `label` names the route in the log.
 */
export async function handleRoute(label: string, run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run();
  } catch (error) {
    return failureResponse(error, label);
  }
}
