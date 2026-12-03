import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isKeycloakEnabled } from './lib/config';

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

  let signedIn: boolean;
  try {
    signedIn = await hasSession(request);
  } catch (error) {
    // The session could not be checked (PostgreSQL or Valkey is not answering):
    // say so, rather than send a signed-in user to sign in again
    console.error('[Auth] Failed to check the session:', error);
    return NextResponse.json(
      { error: 'ServiceUnavailable', message: 'Authentication is temporarily unavailable, try again' },
      { status: 503, headers: { 'Retry-After': '5' } }
    );
  }

  if (!signedIn) {
    if (pathname.startsWith('/api/')) {
      // For API routes, return 401
      return NextResponse.json(
        { error: 'Unauthorized', message: 'Authentication required' },
        { status: 401 }
      );
    }

    // For page routes, redirect to signin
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
