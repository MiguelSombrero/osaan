import { describe, it, expect } from 'vitest';
import type { ReactElement } from 'react';
import { screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { RequireRole } from '../RequireRole';
import { RequireAdmin } from '../RequireAdmin';
import { RequireAuth } from '../RequireAuth';
import { authHandler } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import {
  mockAdminUser,
  mockRegularUser,
  mockUnauthenticated,
  mockAuthDisabled,
} from '@/test/mocks/data';

/** Renders the guard around "Protected Content" and waits until /api/user has answered. */
async function renderGuard(guard: (children: ReactElement) => ReactElement) {
  renderWithProviders(guard(<div>Protected Content</div>));
  await waitForElementToBeRemoved(() => screen.queryByRole('progressbar'));
}

describe('RequireRole', () => {
  it('renders children for a user with the required role', async () => {
    server.use(authHandler(mockAdminUser));

    await renderGuard(children => <RequireRole role="ADMIN">{children}</RequireRole>);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });

  it('renders nothing for a user without the required role', async () => {
    server.use(authHandler(mockRegularUser));

    await renderGuard(children => <RequireRole role="ADMIN">{children}</RequireRole>);

    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('renders nothing and sends a signed-out user to sign in', async () => {
    server.use(authHandler(mockUnauthenticated));

    await renderGuard(children => <RequireRole role="ADMIN">{children}</RequireRole>);

    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith('/api/login'));
  });

  it('renders children without sign-in when auth is disabled (local dev mode)', async () => {
    server.use(authHandler(mockAuthDisabled));

    await renderGuard(children => <RequireRole role="ADMIN">{children}</RequireRole>);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('renders children for any signed-in user when no role is required', async () => {
    server.use(authHandler(mockRegularUser));

    await renderGuard(children => <RequireRole>{children}</RequireRole>);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });
});

// The wrappers pass a role as a plain string, which the type check cannot catch
describe('RequireAdmin', () => {
  it('does not render for non-admin users', async () => {
    server.use(authHandler(mockRegularUser));

    await renderGuard(children => <RequireAdmin>{children}</RequireAdmin>);

    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });
});

describe('RequireAuth', () => {
  it('renders children for any authenticated user', async () => {
    server.use(authHandler(mockRegularUser));

    await renderGuard(children => <RequireAuth>{children}</RequireAuth>);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });
});
