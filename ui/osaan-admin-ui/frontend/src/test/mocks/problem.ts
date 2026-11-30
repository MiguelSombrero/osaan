import { HttpResponse } from 'msw/http';
import type { ProblemDetail } from '@/api/errors';

function problem(status: number, type?: string): ProblemDetail {
  return { ...(type && { type: `https://problems.osaan.fi/${type}` }), title: 'Error', status };
}

/**
 * A ProblemDetail body for a generated error handler, e.g.
 * getCreateSkillMockHandler401(problemBody(401, 'unauthorized')). The specs declare error
 * responses with the success schema, so the body is cast to the type the handler expects.
 */
export function problemBody<T>(status: number, type?: string): T {
  return problem(status, type) as unknown as T;
}

/**
 * A ProblemDetail response with the backend's application/problem+json content type, for a
 * status the spec does not declare (no generated handler answers it).
 */
export function problemResponse(status: number, type?: string) {
  return HttpResponse.json(problem(status, type), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}
