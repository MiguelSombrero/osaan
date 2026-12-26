import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isKeycloakEnabled } from './lib/config';
import { problemResponse, signInRequiredResponse } from './lib/problem';

const publicRoutes = [
  '/',
  '/api/health',
  '/api/auth',
  '/auth/signin',
  '/auth/error',
];

function isPublicRoute(pathname: string): boolean {
  return publicRoutes.some((route) => {
    if (route === pathname) return true;
    if (route.endsWith('*') && pathname.startsWith(route.slice(0, -1)))
      return true;
    if (pathname.startsWith(route + '/')) return true;
    return false;
  });
}

/** Whether a page request is signed in */
async function hasSession(request: NextRequest): Promise<boolean> {
  // No session cookie is signed out, without asking Valkey or PostgreSQL
  if (!getSessionCookie(request)) return false;
  const { getAuth } = await import('./lib/auth');
  const auth = await getAuth();
  return (await auth.api.getSession({ headers: request.headers })) !== null;
}

const maxBodyBytes = 100_000;

async function oversized(request: NextRequest): Promise<boolean> {
  const length = request.headers.get('content-length');
  if (length !== null) return Number(length) > maxBodyBytes;
  if (!request.body) return false;

  // Next keeps a separate copy for the handler. Count chunked input before it gets there.
  const reader = request.body.getReader();
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return false;
    bytes += value.byteLength;
    if (bytes > maxBodyBytes) return true;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (await oversized(request)) {
    return problemResponse(400, { detail: 'Request body exceeds 100 kB' });
  }

  if (!isKeycloakEnabled) {
    return NextResponse.next();
  }

  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  // An API request needs only a session cookie to get past here: its handler
  // reads and checks the session, once, before it can call a service
  if (pathname.startsWith('/api/')) {
    return getSessionCookie(request) ? NextResponse.next() : signInRequiredResponse();
  }

  let signedIn: boolean;
  try {
    signedIn = await hasSession(request);
  } catch (error) {
    // The session could not be checked (PostgreSQL or Valkey is not answering):
    // say so, rather than send a signed-in user to sign in again. A rewrite
    // keeps the address, so trying again asks for the same page.
    console.error('[Auth] Failed to check the session:', error);
    return NextResponse.rewrite(new URL('/auth/unavailable', request.url));
  }

  if (!signedIn) {
    const signInUrl = new URL('/auth/signin', request.url);
    signInUrl.searchParams.set('callbackUrl', pathname + search);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

/**
 * Configure which routes should run the proxy
 */
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public).*)',
  ],
};
