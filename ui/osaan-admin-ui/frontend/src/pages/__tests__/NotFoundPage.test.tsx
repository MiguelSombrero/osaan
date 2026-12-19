import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen } from '@/test/utils/renderWithProviders';
import { useAuth } from '@/hooks/useAuth';
import { authHandler } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import { mockAdminUser, mockRegularUser } from '@/test/mocks/data';
import NotFoundPage from '../NotFoundPage';

// Shows once /api/user has answered: until then nobody is known to be an admin
function Answered() {
  const { isSuccess } = useAuth();
  return isSuccess ? <span>answered</span> : null;
}

describe('NotFoundPage', () => {
  it('gives an admin a link back to Skills, as a link', async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<NotFoundPage />);

    expect(await screen.findByRole('link', { name: 'Takaisin Osaamisiin' })).toHaveAttribute(
      'href',
      '/skills'
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Sivua ei löytynyt' })).toBeVisible();
    expect(
      screen.getByText('Tällä osoitteella ei ole sivua. Tarkista osoite tai palaa Osaamisiin.')
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Kirjaudu ulos' })).not.toBeInTheDocument();
  });

  it('gives a user without the ADMIN role sign-out only, and nothing that names the admin UI', async () => {
    server.use(authHandler(mockRegularUser));

    renderWithProviders(
      <>
        <NotFoundPage />
        <Answered />
      </>
    );
    await screen.findByText('answered');

    expect(screen.getByRole('heading', { level: 1, name: 'Sivua ei löytynyt' })).toBeVisible();
    expect(screen.getByText('Etsimääsi sivua ei ole olemassa.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Kirjaudu ulos' })).toHaveAttribute(
      'href',
      '/api/logout'
    );
    // Skills is behind the role: not even its name may show
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.queryByText(/osaami/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ylläpi/i)).not.toBeInTheDocument();
  });
});
