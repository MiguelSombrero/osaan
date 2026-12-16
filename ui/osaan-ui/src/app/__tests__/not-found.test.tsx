import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NotFound from '@/app/not-found';
import { renderWithProviders } from '@/test/renderWithProviders';

vi.mock('@/lib/auth/client', () => ({
  authClient: { useSession: () => ({ data: null, isPending: false }), signIn: { social: vi.fn() } },
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/no-such-page' }));

describe('the not-found page', () => {
  it('says the page is not there and links home', () => {
    renderWithProviders(<NotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'Sivua ei löydy' })).toBeVisible();
    expect(screen.getByText('Osoite on väärä tai sivu on poistettu.')).toBeVisible();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Etusivulle' })).toHaveAttribute('href', '/');
  });
});
