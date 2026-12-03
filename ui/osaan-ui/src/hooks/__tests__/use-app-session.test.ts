import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppSession } from '@/hooks/use-app-session';

const client = vi.hoisted(() => ({
  session: { data: null as unknown, isPending: false },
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

const signedIn = (roles: string[] | undefined) => ({
  data: {
    user: { id: 'u1', name: 'Mikko Virtanen', email: 'mikko@example.com' },
    session: { roles },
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

  it('reports nobody signed in, and nobody a manager', () => {
    client.session = { data: null, isPending: false };

    const { result } = renderHook(() => useAppSession());

    expect(result.current).toMatchObject({
      status: 'unauthenticated',
      isAuthenticated: false,
      userId: null,
      isManager: false,
    });
  });

  it('gives the signed-in user', () => {
    client.session = signedIn(['USER']);

    const { result } = renderHook(() => useAppSession());

    expect(result.current).toMatchObject({
      status: 'authenticated',
      userId: 'u1',
      userName: 'Mikko Virtanen',
      userEmail: 'mikko@example.com',
    });
  });

  it.each([
    [['MANAGER', 'USER'], true],
    [['manager'], true],
    [['osaan_manager'], true],
    [['USER'], false],
    [['ADMIN'], false],
    [[], false],
    [undefined, false],
  ])('maps the roles %j to manager: %s', (roles, isManager) => {
    client.session = signedIn(roles);

    const { result } = renderHook(() => useAppSession());

    expect(result.current.isManager).toBe(isManager);
  });

  it('signs in through Keycloak and comes back to the page asked for', () => {
    client.session = { data: null, isPending: false };
    const { result } = renderHook(() => useAppSession());

    result.current.signIn('/subscriptions');
    result.current.signIn();

    expect(client.signInSocial).toHaveBeenNthCalledWith(1, { provider: 'keycloak', callbackURL: '/subscriptions' });
    expect(client.signInSocial).toHaveBeenNthCalledWith(2, { provider: 'keycloak', callbackURL: '/competences' });
  });

  it('signs out', () => {
    client.session = signedIn(['USER']);
    const { result } = renderHook(() => useAppSession());

    result.current.signOut();

    expect(client.signOut).toHaveBeenCalledOnce();
    // The 401s that in-flight requests get must not pull the browser away from Keycloak's logout
    expect(client.setSigningOut).toHaveBeenCalledWith(true);
  });

  it('lets the page send the user to sign in again when sign-out failed', async () => {
    client.session = signedIn(['USER']);
    client.signOut.mockResolvedValue({ data: null, error: { status: 500 } });
    const { result } = renderHook(() => useAppSession());

    result.current.signOut();

    await vi.waitFor(() => expect(client.setSigningOut).toHaveBeenLastCalledWith(false));
  });
});
