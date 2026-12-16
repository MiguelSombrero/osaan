import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthErrorPage from '@/app/auth/error/page';
import { renderWithProviders } from '@/test/renderWithProviders';

const mocks = vi.hoisted(() => ({ query: new URLSearchParams() }));

vi.mock('@/lib/auth/client', () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }), signIn: { social: vi.fn() } },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/auth/error',
  useSearchParams: () => mocks.query,
}));

describe('the sign-in error page', () => {
  beforeEach(() => {
    mocks.query = new URLSearchParams();
  });

  it.each([
    ['access_denied', 'Tunnuksellasi ei ole pääsyä Osaamiseen. Pyydä pääsyä ylläpidolta.'],
    ['state_mismatch', 'Kirjautuminen vanhentui tai se oli jo käytetty. Aloita alusta.'],
    ['please_restart_the_process', 'Kirjautuminen vanhentui tai se oli jo käytetty. Aloita alusta.'],
    ['oauth_provider_not_found', 'Kirjautumista ei ole asetettu oikein. Kerro asiasta ylläpidolle.'],
    ['server_error', 'Kirjautuminen keskeytyi. Yritä uudelleen.'],
  ])('says what happened for %s', (code, message) => {
    mocks.query = new URLSearchParams({ error: code });

    renderWithProviders(<AuthErrorPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Kirjautuminen ei onnistunut' })).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
  });

  it('gives the default message when no code came back', () => {
    renderWithProviders(<AuthErrorPage />);

    expect(screen.getByText('Kirjautuminen keskeytyi. Yritä uudelleen.')).toBeVisible();
  });

  it('offers two links and no button: a link is one control, not two', () => {
    renderWithProviders(<AuthErrorPage />);

    const main = within(screen.getByRole('main'));
    expect(main.getByRole('link', { name: 'Kirjaudu uudelleen' })).toHaveAttribute('href', '/auth/signin');
    expect(main.getByRole('link', { name: 'Etusivulle' })).toHaveAttribute('href', '/');
    expect(main.queryByRole('button')).toBeNull();
    expect(main.getAllByRole('link')).toHaveLength(2);
  });
});
