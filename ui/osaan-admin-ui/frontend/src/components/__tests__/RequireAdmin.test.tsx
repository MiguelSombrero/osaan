import { describe, it, expect } from 'vitest';
import { http } from 'msw/http';
import { screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { RequireAdmin } from '../RequireAdmin';
import { authHandler } from '@/test/mocks/handlers';
import { problemResponse } from '@/test/mocks/problem';
import { server } from '@/test/mocks/server';
import {
  mockAdminUser,
  mockRegularUser,
  mockUnauthenticated,
  mockAuthDisabled,
} from '@/test/mocks/data';

/** Renders the guard around "Protected Content" and waits until /api/user has answered. */
async function renderGuard(initialRoute = '/') {
  renderWithProviders(
    <RequireAdmin>
      <div>Protected Content</div>
    </RequireAdmin>,
    { initialRoute }
  );
  await waitForElementToBeRemoved(() => screen.queryByRole('progressbar'));
}

describe('RequireAdmin', () => {
  it('renders children for an admin', async () => {
    server.use(authHandler(mockAdminUser));

    await renderGuard();

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });

  it('shows the 404 page to a user without the ADMIN role', async () => {
    server.use(authHandler(mockRegularUser));

    await renderGuard();

    expect(screen.getByRole('heading', { name: 'Sivua ei löytynyt' })).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('renders nothing and sends a signed-out user to sign in', async () => {
    server.use(authHandler(mockUnauthenticated));

    await renderGuard();

    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sivua ei löytynyt' })).not.toBeInTheDocument();
    // Not the failure page either: nothing has failed, the redirect is on its way
    expect(
      screen.queryByRole('heading', { name: 'Kirjautuminen epäonnistui' })
    ).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith('/api/login'));
  });

  // Signing in again by itself would loop: the failure would redirect straight back here
  it('says the sign-in failed and offers sign-in as a link, without starting it', async () => {
    server.use(authHandler(mockUnauthenticated));

    await renderGuard('/skills?signin=failed');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Kirjautuminen epäonnistui' })
    ).toBeVisible();
    expect(screen.getByText(/^Kirjautumista ei saatu valmiiksi\./)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Kirjaudu sisään' })).toHaveAttribute(
      'href',
      '/api/login'
    );
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('renders children without sign-in when auth is disabled (local dev mode)', async () => {
    server.use(authHandler(mockAuthDisabled));

    await renderGuard();

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('shows an error with a retry when /api/user fails, and renders children once it answers', async () => {
    const user = userEvent.setup();
    server.use(http.get('*/api/user', () => problemResponse(500)));

    await renderGuard();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Kirjautumista ei voitu tarkistaa' })
    ).toBeVisible();
    expect(screen.getByText(/^Yhteys palveluun ei toiminut/)).toBeVisible();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();

    server.use(authHandler(mockAdminUser));
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));

    expect(await screen.findByText('Protected Content')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Kirjautumista ei voitu tarkistaa' })
    ).not.toBeInTheDocument();
  });
});
