import { NextResponse } from 'next/server';

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

// The sign-in failures have a type both backends-for-frontends use (ui/auth-problems.json)
const TYPES: Record<number, string> = {
  401: 'https://problems.osaan.fi/unauthorized',
  503: 'https://problems.osaan.fi/service-unavailable',
};

const statusTitle = (status: number) => TITLES[status] ?? (status >= 500 ? 'Server Error' : 'Request Failed');

/**
 * A failure of a route handler or of the route guard, as the services and the admin backend send
 * it: a ProblemDetail (RFC 9457) as `application/problem+json` with the real status.
 */
export function problemResponse(
  status: number,
  options: { type?: string; title?: string; detail?: string; errors?: unknown; refusals?: unknown; missingSkillIds?: unknown; headers?: Record<string, string> } = {}
): NextResponse {
  const { type = TYPES[status], title = statusTitle(status), detail, errors, refusals, missingSkillIds, headers } = options;
  return NextResponse.json(
    { ...(type && { type }), title, status, ...(detail !== undefined && { detail }), ...(errors !== undefined && { errors }), ...(refusals !== undefined && { refusals }), ...(missingSkillIds !== undefined && { missingSkillIds }) },
    { status, headers: { 'Content-Type': 'application/problem+json', ...headers } }
  );
}

export const signInRequiredResponse = () => problemResponse(401, { detail: 'Authentication required' });

export const authUnavailableResponse = () =>
  problemResponse(503, {
    detail: 'Authentication is temporarily unavailable, try again',
    headers: { 'Retry-After': '5' },
  });
