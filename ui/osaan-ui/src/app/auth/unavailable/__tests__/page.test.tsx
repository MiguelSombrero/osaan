import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AuthUnavailablePage from '@/app/auth/unavailable/page';
import { renderWithProviders } from '@/test/renderWithProviders';

vi.mock('@/lib/auth/client', () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }), signIn: { social: vi.fn() } },
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/manager' }));

describe('the sign-in unavailable page', () => {
  it('says the session cannot be checked and offers a button to try again', () => {
    renderWithProviders(<AuthUnavailablePage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Palvelu ei vastaa' })).toBeVisible();
    expect(
      screen.getByText('Kirjautumista ei voi tarkistaa juuri nyt. Yritä hetken kuluttua uudelleen.')
    ).toBeVisible();
    // The page is shown under the address asked for: trying again is a reload, so a button, not a link
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('button', { name: 'Yritä uudelleen' })).toBeEnabled();
    expect(main.queryByRole('link')).toBeNull();
  });
});
