import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignInPage from '@/app/auth/signin/page';
import { renderWithProviders } from '@/test/renderWithProviders';

const mocks = vi.hoisted(() => ({
  social: vi.fn(),
  replace: vi.fn(),
  query: new URLSearchParams(),
}));

vi.mock('@/lib/auth/client', () => ({ authClient: { signIn: { social: mocks.social } } }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => mocks.query,
}));

describe('the sign-in page', () => {
  beforeEach(() => {
    mocks.social.mockReset().mockResolvedValue({ data: {}, error: null });
    mocks.replace.mockReset();
  });

  it('starts the Keycloak sign-in and returns to the page asked for', async () => {
    mocks.query = new URLSearchParams({ callbackUrl: '/manager?skill=Java' });

    renderWithProviders(<SignInPage />);

    await waitFor(() =>
      expect(mocks.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/manager?skill=Java' })
    );
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it.each(['https://evil.example/', '//evil.example/', 'javascript:alert(1)'])(
    'does not return to %s',
    async (callbackUrl) => {
      mocks.query = new URLSearchParams({ callbackUrl });

      renderWithProviders(<SignInPage />);

      await waitFor(() =>
        expect(mocks.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/' })
      );
    }
  );

  it('shows the error page when sign-in cannot start', async () => {
    mocks.query = new URLSearchParams();
    mocks.social.mockResolvedValue({ data: null, error: { status: 503 } });

    renderWithProviders(<SignInPage />);

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/auth/error?error=server_error'));
  });

  it('says it is taking the user to sign in, and starts again when the user asks', async () => {
    const user = userEvent.setup();
    mocks.query = new URLSearchParams({ callbackUrl: '/manager' });

    renderWithProviders(<SignInPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Kirjaudutaan sisään' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Siirrytään kirjautumissivulle.');
    await waitFor(() => expect(mocks.social).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));

    expect(mocks.social).toHaveBeenCalledTimes(2);
    expect(mocks.social).toHaveBeenLastCalledWith({ provider: 'keycloak', callbackURL: '/manager' });
  });
});
