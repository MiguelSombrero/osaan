let signingOut = false;

/**
 * Called when the user signs out: requests still in flight answer 401 once the
 * session has ended, and sending the browser to sign in then would take it
 * from Keycloak's logout, which is where the sign-out is taking it.
 */
export function setSigningOut(value: boolean): void {
  signingOut = value;
}

/**
 * Sends the browser to sign in, to come back to the page it is on. For a
 * request the server answered 401: the session ended or Keycloak rejected its
 * renewal, and only signing in again helps.
 */
export function redirectToSignIn(): void {
  if (signingOut) return;
  const { pathname, search } = window.location;
  if (pathname.startsWith('/auth/')) return;
  // A full navigation, to leave the app's state behind
  const signIn = new URL('/auth/signin', window.location.origin);
  signIn.searchParams.set('callbackUrl', pathname + search);
  window.location.assign(signIn.toString());
}
