import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw/http';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import TopBar from '../TopBar';
import { useAuth } from '@/hooks/useAuth';
import { authHandler } from '@/test/mocks/handlers';
import { problemResponse } from '@/test/mocks/problem';
import { server } from '@/test/mocks/server';
import { mockAdminUser, mockUnauthenticated, mockAuthDisabled } from '@/test/mocks/data';

// Shows once /api/user has answered, so a test can look at TopBar after the answer
function Answered() {
  const { isSuccess, isError } = useAuth();
  return isSuccess || isError ? <span>answered</span> : null;
}

describe('TopBar', () => {
  it('shows logout button when user is authenticated', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<TopBar />);

    expect(await screen.findByRole('button', { name: 'Kirjaudu ulos' })).toBeInTheDocument();
  });

  it('shows login button when user is not authenticated', async () => {
    server.use(authHandler(mockUnauthenticated));

    renderWithProviders(<TopBar />);

    expect(await screen.findByRole('button', { name: 'Kirjaudu sisään' })).toBeInTheDocument();
  });

  it('hides auth buttons when auth is disabled', async () => {
    server.use(authHandler(mockAuthDisabled));

    renderWithProviders(
      <>
        <TopBar />
        <Answered />
      </>
    );

    await screen.findByText('answered');
    expect(screen.queryByRole('button', { name: 'Kirjaudu sisään' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirjaudu ulos' })).not.toBeInTheDocument();
  });

  // A 503 keeps the session, so offering to sign in would be wrong
  it('offers neither sign-in nor sign-out while the session cannot be checked', async () => {
    server.use(http.get('*/api/user', () => problemResponse(503, 'service-unavailable')));

    renderWithProviders(
      <>
        <TopBar />
        <Answered />
      </>
    );

    await screen.findByText('answered');
    expect(screen.queryByRole('button', { name: 'Kirjaudu sisään' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirjaudu ulos' })).not.toBeInTheDocument();
  });

  it('redirects to login endpoint when login button is clicked', async () => {
    const user = userEvent.setup();
    server.use(authHandler(mockUnauthenticated));

    renderWithProviders(<TopBar />);

    await user.click(await screen.findByRole('button', { name: 'Kirjaudu sisään' }));

    expect(window.location.assign).toHaveBeenCalledWith('/api/login');
  });

  it('redirects to logout endpoint when logout button is clicked', async () => {
    const user = userEvent.setup();
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<TopBar />);

    await user.click(await screen.findByRole('button', { name: 'Kirjaudu ulos' }));

    expect(window.location.assign).toHaveBeenCalledWith('/api/logout');
  });

  it('changes language to English when selected', async () => {
    const user = userEvent.setup();
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<TopBar />);

    await user.click(await screen.findByRole('button', { name: 'Vaihda kieli' }));
    await user.click(screen.getByRole('menuitem', { name: 'English' }));

    expect(await screen.findByRole('button', { name: 'Logout' })).toBeInTheDocument();
  });
});
