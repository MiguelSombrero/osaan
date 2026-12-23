import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authFailureResponse } from './auth/api-errors';
import { problemResponse, signInRequiredResponse } from './problem';
import { UpstreamError, UpstreamUnavailableError } from './upstream-errors';

/** Request input a route rejects; `handleRoute` answers it with a 400 problem. */
class RequestValidationError extends Error {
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

// What a service said stays in the log, never in the answer.
function failureResponse(error: unknown, label: string): NextResponse {
  if (error instanceof RequestValidationError) {
    return problemResponse(400, { title: 'Validation failed', errors: z.flattenError(error.error) });
  }
  const authFailure = authFailureResponse(error);
  if (authFailure) return authFailure;

  if (error instanceof UpstreamError) {
    if (error.status === 401) return signInRequiredResponse();
    if (error.status < 500) {
      // `refusals` is structured data about the people a team names, not text
      const { type, title, detail, refusals } = error.problem;
      return problemResponse(error.status, { type, title, detail, refusals });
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
