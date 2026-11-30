import { HttpResponse } from 'msw/http';

/** A ProblemDetail response as the admin backend and skill-catalog-service send it. */
export function problemResponse(status: number, type?: string) {
  return HttpResponse.json(
    { ...(type && { type: `https://problems.osaan.fi/${type}` }), title: 'Error', status },
    { status, headers: { 'Content-Type': 'application/problem+json' } }
  );
}
