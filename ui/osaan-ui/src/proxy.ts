import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isKeycloakEnabled } from './lib/config';
import { signInRequiredResponse } from './lib/problem';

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

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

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
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public).*)',
  ],
};
