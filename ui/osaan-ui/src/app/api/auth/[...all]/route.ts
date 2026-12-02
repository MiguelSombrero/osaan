import { isKeycloakEnabled } from '@/lib/config';

// Better Auth serves everything under /api/auth: sign-in, the Keycloak
// callback, the session and sign-out.
async function handle(request: Request): Promise<Response> {
  if (!isKeycloakEnabled) {
    // Sign-in is off: nobody is signed in, and nothing else is on offer
    if (new URL(request.url).pathname.endsWith('/get-session')) return Response.json(null);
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
