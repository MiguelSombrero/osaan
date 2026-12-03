import { afterEach, describe, expect, it, vi } from 'vitest';
import { redirectToSignIn, setSigningOut } from '@/lib/auth/redirect';

function at(url: string) {
  const { pathname, search, origin } = new URL(url);
  const location = { pathname, search, origin, assign: vi.fn() };
  vi.stubGlobal('location', location);
  return location.assign;
}

describe('redirectToSignIn', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setSigningOut(false);
  });

  it('sends the browser to sign in and back to the page it is on', () => {
    const assign = at('http://localhost:3000/manager?skill=Java');

    redirectToSignIn();

    expect(assign).toHaveBeenCalledWith('http://localhost:3000/auth/signin?callbackUrl=%2Fmanager%3Fskill%3DJava');
  });

  it('does nothing on the auth pages, so that sign-in is not interrupted', () => {
    const assign = at('http://localhost:3000/auth/signin');

    redirectToSignIn();

    expect(assign).not.toHaveBeenCalled();
  });

  it('stays put while the user is signing out, so that Keycloak\'s logout is not interrupted', () => {
    const assign = at('http://localhost:3000/competences');
    setSigningOut(true);

    redirectToSignIn();

    expect(assign).not.toHaveBeenCalled();
  });
});
