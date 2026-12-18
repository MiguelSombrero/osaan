import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test/utils/renderWithProviders';
import { authHandler } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import { mockAdminUser, mockRegularUser, mockSkills, skillsBackedBy } from '@/test/mocks/data';
import i18n from '@/test/i18n';
import App from '../App';

describe('App routing', () => {
  it('redirects / to the skills page', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/' });

    expect(await screen.findByRole('heading', { name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Osaamiset' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps the navigation on the page, with no menu button, on a wide screen', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<App />, { initialRoute: '/skills' });

    expect(await screen.findByRole('link', { name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Avaa valikko' })).not.toBeInTheDocument();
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

describe('App navigation on a narrow screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(async () => {
    // The test above leaves the shared i18n in English
    await i18n.changeLanguage('fi');
    // Every query for a width below a breakpoint matches
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  it('keeps the navigation in a drawer that its button opens and a choice closes', async () => {
    server.use(authHandler(mockAdminUser), ...skillsBackedBy(mockSkills));
    const user = userEvent.setup();

    renderWithProviders(<App />, { initialRoute: '/skills' });

    await screen.findByRole('heading', { name: 'Osaamiset' });
    expect(screen.queryByRole('link', { name: 'Osaamiset' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Avaa valikko' }));
    await user.click(await screen.findByRole('link', { name: 'Osaamiset' }));

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Osaamiset' })).not.toBeInTheDocument()
    );
  });

  it('offers a user without the ADMIN role no menu, as there is nothing in it', async () => {
    server.use(authHandler(mockRegularUser));

    renderWithProviders(<App />, { initialRoute: '/skills' });

    await screen.findByRole('heading', { name: 'Sivua ei löytynyt' });
    expect(screen.queryByRole('button', { name: 'Avaa valikko' })).not.toBeInTheDocument();
  });
});
