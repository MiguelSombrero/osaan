import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent } from '@/test/utils/renderWithProviders';
import { authHandler } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import { mockAdminUser, mockRegularUser, mockSkills, skillsBackedBy } from '@/test/mocks/data';
import App from '../App';

describe('App routing', () => {
  it('redirects / to the skills page', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/' });

    expect(await screen.findByRole('heading', { name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Osaamiset' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the 404 page for a path that is no route', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/no-such-page' });

    expect(await screen.findByRole('heading', { name: 'Sivua ei löytynyt' })).toBeInTheDocument();
  });

  it('shows a user without the ADMIN role the 404 page on every route and no navigation', async () => {
    server.use(authHandler(mockRegularUser));

    renderWithProviders(<App />, { initialRoute: '/skills' });

    expect(await screen.findByRole('heading', { name: 'Sivua ei löytynyt' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Osaamiset' })).not.toBeInTheDocument();
  });

  it("shows MUI's own texts in the chosen language", async () => {
    server.use(authHandler(mockAdminUser), ...skillsBackedBy(mockSkills));
    const user = userEvent.setup();

    renderWithProviders(<App />, { initialRoute: '/skills' });

    expect(await screen.findByText('Rivejä per sivu:')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Vaihda kieli' }));
    await user.click(screen.getByRole('menuitem', { name: 'English' }));

    expect(await screen.findByText('Rows per page:')).toBeInTheDocument();
  });
});
