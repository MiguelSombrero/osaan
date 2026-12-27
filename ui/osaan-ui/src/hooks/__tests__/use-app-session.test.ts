import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppSession } from '@/hooks/use-app-session';

const client = vi.hoisted(() => ({
  session: { data: null, isPending: false } as { data: unknown; isPending: boolean; error?: { status: number } },
  signInSocial: vi.fn(),
  signOut: vi.fn(),
  setSigningOut: vi.fn(),
}));

vi.mock('@/lib/auth/redirect', () => ({ setSigningOut: client.setSigningOut }));

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => client.session,
    signIn: { social: client.signInSocial },
    signOut: client.signOut,
  },
}));

const signedIn = () => ({
  data: {
    user: { id: 'u1', name: 'Mikko Virtanen', email: 'mikko@example.com' },
  },
  isPending: false,
});

describe('useAppSession', () => {
  beforeEach(() => {
    client.signInSocial.mockReset();
    client.signOut.mockReset().mockResolvedValue({ data: {}, error: null });
    client.setSigningOut.mockReset();
  });

  it('reports a session that is still being read as loading', () => {
    client.session = { data: null, isPending: true };

    const { result } = renderHook(() => useAppSession());

    expect(result.current).toMatchObject({ status: 'loading', isLoading: true, isAuthenticated: false });
  });

  it('reports nobody signed in', () => {
    client.session = { data: null, isPending: false };

    const { result } = renderHook(() => useAppSession());

    expect(result.current).toMatchObject({
      status: 'unauthenticated',
      isAuthenticated: false,
      userId: null,
    });
  });

  it('gives the signed-in user', () => {
    client.session = signedIn();

    const { result } = renderHook(() => useAppSession());

    expect(result.current).toMatchObject({
      status: 'authenticated',
      userId: 'u1',
      userName: 'Mikko Virtanen',
      userEmail: 'mikko@example.com',
    });
  });

  it('treats a refused session as signed out', () => {
    client.session = { data: null, isPending: false, error: { status: 401 } };
    const { result } = renderHook(() => useAppSession());
    expect(result.current.status).toBe('unauthenticated');
  });

  it('signs in through Keycloak and comes back to the page asked for', () => {
    client.session = { data: null, isPending: false };
    const { result } = renderHook(() => useAppSession());

    result.current.signIn('/manager');
    result.current.signIn();

    expect(client.signInSocial).toHaveBeenNthCalledWith(1, { provider: 'keycloak', callbackURL: '/manager' });
    expect(client.signInSocial).toHaveBeenNthCalledWith(2, { provider: 'keycloak', callbackURL: '/' });
  });

  it('signs out', () => {
    client.session = signedIn();
    const { result } = renderHook(() => useAppSession());

    result.current.signOut();

    expect(client.signOut).toHaveBeenCalledOnce();
    // The 401s that in-flight requests get must not pull the browser away from Keycloak's logout
    expect(client.setSigningOut).toHaveBeenCalledWith(true);
  });

  it('lets the page send the user to sign in again when sign-out failed', async () => {
    client.session = signedIn();
    client.signOut.mockResolvedValue({ data: null, error: { status: 500 } });
    const { result } = renderHook(() => useAppSession());

    result.current.signOut();

    await vi.waitFor(() => expect(client.setSigningOut).toHaveBeenLastCalledWith(false));
  });
});
