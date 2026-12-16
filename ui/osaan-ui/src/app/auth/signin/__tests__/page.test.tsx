import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignInPage from '@/app/auth/signin/page';
import { renderWithProviders } from '@/test/renderWithProviders';

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  return { social: vi.fn(), replace, router: { replace } };
});

vi.mock('@/lib/auth/client', () => ({ authClient: { signIn: { social: mocks.social } } }));
vi.mock('next/navigation', () => ({
  useRouter: () => mocks.router,
}));

// The page reads the address it was opened at
const visit = (query: Record<string, string>) =>
  window.history.replaceState({}, '', '/auth/signin?' + new URLSearchParams(query));

describe('the sign-in page', () => {
  beforeEach(() => {
    mocks.social.mockReset().mockResolvedValue({ data: {}, error: null });
    mocks.replace.mockReset();
  });

  it('starts the Keycloak sign-in and returns to the page asked for', async () => {
    visit({ callbackUrl: '/manager?skill=Java' });

    renderWithProviders(<SignInPage />);

    await waitFor(() =>
      expect(mocks.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/manager?skill=Java' })
    );
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it.each(['https://evil.example/', '//evil.example/', 'javascript:alert(1)'])(
    'does not return to %s',
    async (callbackUrl) => {
      visit({ callbackUrl });

      renderWithProviders(<SignInPage />);

      await waitFor(() =>
        expect(mocks.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/' })
      );
    }
  );

  it('shows the error page when sign-in cannot start', async () => {
    visit({});
    mocks.social.mockResolvedValue({ data: null, error: { status: 503 } });

    renderWithProviders(<SignInPage />);

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/auth/error?error=server_error'));
  });

  it('says it is taking the user to sign in, and starts again when the user asks', async () => {
    const user = userEvent.setup();
    visit({ callbackUrl: '/manager' });

    renderWithProviders(<SignInPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Kirjaudutaan sisään' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Siirrytään kirjautumissivulle.');
    expect(screen.getByText('Ei etene?')).toBeVisible();
    await waitFor(() => expect(mocks.social).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));

    expect(mocks.social).toHaveBeenCalledTimes(2);
    expect(mocks.social).toHaveBeenLastCalledWith({ provider: 'keycloak', callbackURL: '/manager' });
  });
});
