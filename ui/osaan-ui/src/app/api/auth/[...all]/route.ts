import { PROVIDER_ID } from '@/lib/auth/provider';
import { isKeycloakEnabled } from '@/lib/config';

const SESSION = '/api/auth/get-session';

// The Better Auth endpoints the browser uses, which a new `authClient` call may have to join. Every
// other one answers 404: some hand out the Keycloak tokens, and `disabledPaths` would let through
// those a later version adds.
const SERVED = new Set([
  '/api/auth/sign-in/social',
  `/api/auth/callback/${PROVIDER_ID}`,
  SESSION,
  '/api/auth/sign-out',
]);

async function handle(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!SERVED.has(pathname)) return new Response(null, { status: 404 });

  if (!isKeycloakEnabled) {
    // Sign-in is off: nobody is signed in, and nothing else is on offer
    if (pathname === SESSION) return Response.json(null);
    return Response.json({ error: 'Sign-in is disabled' }, { status: 404 });
  }

  try {
    const { getAuth } = await import('@/lib/auth');
    return (await getAuth()).handler(request);
  } catch (error) {
    console.error('[Auth] The auth service is not ready:', error);
    return Response.json(
      { error: 'ServiceUnavailable', message: 'Authentication is temporarily unavailable' },
      { status: 503, headers: { 'Retry-After': '5' } }
    );
  }
}

export { handle as GET, handle as POST };
