import { HttpResponse } from 'msw/http';
import type { ProblemDetail } from '@/api/errors';

/**
 * A ProblemDetail body for a generated error handler, e.g.
 * getCreateSkillMockHandler401(problemBody(401, 'unauthorized')).
 */
export function problemBody(status: number, type?: string): ProblemDetail {
  return { ...(type && { type: `https://problems.osaan.fi/${type}` }), title: 'Error', status };
}

/**
 * A ProblemDetail response with the backend's application/problem+json content type, for a
 * status the spec does not declare (no generated handler answers it).
 */
export function problemResponse(status: number, type?: string) {
  return HttpResponse.json(problemBody(status, type), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}
