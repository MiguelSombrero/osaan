import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent } from '@/test/utils/renderWithProviders';
import { authHandler } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import { mockAdminUser, mockRegularUser } from '@/test/mocks/data';
import App from '../App';

describe('App routing', () => {
  it('redirects / to the skills page', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/' });

    expect(await screen.findByRole('heading', { name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Osaamiset' })).toHaveClass('Mui-selected');
  });

  it('navigates to the employees page from the left navigation', async () => {
    server.use(authHandler(mockAdminUser));
    const user = userEvent.setup();

    renderWithProviders(<App />, { initialRoute: '/skills' });

    await user.click(await screen.findByRole('button', { name: 'Työntekijät' }));

    expect(await screen.findByText('Employees (not implemented)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Työntekijät' })).toHaveClass('Mui-selected');
    expect(screen.queryByRole('heading', { name: 'Osaamiset' })).not.toBeInTheDocument();
  });

  it('shows the 404 page for a path that is no route', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/no-such-page' });

    expect(await screen.findByRole('heading', { name: 'Sivua ei löytynyt' })).toBeInTheDocument();
  });

  it('shows a user without the ADMIN role the 404 page on every route and no navigation', async () => {
    server.use(authHandler(mockRegularUser));

    renderWithProviders(<App />, { initialRoute: '/employees' });

    expect(await screen.findByRole('heading', { name: 'Sivua ei löytynyt' })).toBeInTheDocument();
    expect(screen.queryByText('Employees (not implemented)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Osaamiset' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Työntekijät' })).not.toBeInTheDocument();
  });
});
