import { beforeEach, describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http } from 'msw/http';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import TopBar from '../TopBar';
import { useAuth } from '@/hooks/useAuth';
import { authHandler } from '@/test/mocks/handlers';
import { problemResponse } from '@/test/mocks/problem';
import { server } from '@/test/mocks/server';
import i18n from '@/test/i18n';
import {
  mockAdminUser,
  mockRegularUser,
  mockUnauthenticated,
  mockAuthDisabled,
} from '@/test/mocks/data';

// Shows once /api/user has answered, so a test can look at TopBar after the answer
function Answered() {
  const { isSuccess, isError } = useAuth();
  return isSuccess || isError ? <span>answered</span> : null;
}

const signOut = { name: 'Kirjaudu ulos' };
const signIn = { name: 'Kirjaudu sisään' };

/** The menu, opened. Its button is named after the admin once /api/user has said who it is. */
async function openMenu(name = 'Käyttäjävalikko: Admin User') {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name }));
  return { user, menu: await screen.findByRole('menu') };
}

describe('TopBar user menu', () => {
  // The language test below leaves the shared i18n in English
  beforeEach(() => i18n.changeLanguage('fi'));

  it("shows the signed-in admin's name on its button and at the top of the menu", async () => {
    server.use(authHandler(mockAdminUser));

    renderWithProviders(<TopBar />);

    const button = await screen.findByRole('button', { name: 'Käyttäjävalikko: Admin User' });
    expect(button).toHaveTextContent('Admin User');
    await userEvent.setup().click(button);
    expect(within(await screen.findByRole('menu')).getByText('Admin User')).toBeInTheDocument();
  });

  it('offers sign-out, and signs out through the backend', async () => {
    server.use(authHandler(mockAdminUser));
    renderWithProviders(<TopBar />);

    const { user, menu } = await openMenu();
    expect(within(menu).queryByRole('menuitem', signIn)).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', signOut));

    expect(window.location.assign).toHaveBeenCalledWith('/api/logout');
  });

  it('offers sign-in to a visitor who is not signed in, and nothing about a name', async () => {
    server.use(authHandler(mockUnauthenticated));
    renderWithProviders(<TopBar />);

    const { user, menu } = await openMenu('Vaihda kieli');
    expect(within(menu).queryByRole('menuitem', signOut)).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', signIn));

    expect(window.location.assign).toHaveBeenCalledWith('/api/login');
  });

  it('offers neither sign-in nor sign-out when auth is disabled', async () => {
    server.use(authHandler(mockAuthDisabled));
    renderWithProviders(
      <>
        <TopBar />
        <Answered />
      </>
    );
    await screen.findByText('answered');

    const { menu } = await openMenu('Vaihda kieli');
    expect(within(menu).queryByRole('menuitem', signIn)).not.toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', signOut)).not.toBeInTheDocument();
  });

  // A 503 keeps the session, so offering to sign in would be wrong
  it('offers neither sign-in nor sign-out while the session cannot be checked, but the language', async () => {
    server.use(http.get('*/api/user', () => problemResponse(503, 'service-unavailable')));
    renderWithProviders(
      <>
        <TopBar />
        <Answered />
      </>
    );
    await screen.findByText('answered');

    const { menu } = await openMenu('Vaihda kieli');
    expect(within(menu).queryByRole('menuitem', signIn)).not.toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', signOut)).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: 'English' })).toBeInTheDocument();
  });

  it('marks the language in use and changes it', async () => {
    server.use(authHandler(mockAdminUser));
    renderWithProviders(<TopBar />);

    const { user, menu } = await openMenu();
    expect(within(menu).getByRole('menuitemradio', { name: 'Suomi' })).toBeChecked();
    expect(within(menu).getByRole('menuitemradio', { name: 'English' })).not.toBeChecked();
    await user.click(within(menu).getByRole('menuitemradio', { name: 'English' }));

    await user.click(await screen.findByRole('button', { name: 'User menu: Admin User' }));
    const english = await screen.findByRole('menu');
    expect(within(english).getByRole('menuitemradio', { name: 'English' })).toBeChecked();
    expect(within(english).getByRole('menuitem', { name: 'Logout' })).toBeInTheDocument();
  });

  it('keeps the focus on the menu button when the menu closes', async () => {
    server.use(authHandler(mockAdminUser));
    renderWithProviders(<TopBar />);

    const { user } = await openMenu();
    await user.keyboard('{Escape}');

    // The button is hidden from the accessibility tree until the menu has left
    expect(
      await screen.findByRole('button', { name: 'Käyttäjävalikko: Admin User' })
    ).toHaveFocus();
  });
});

describe('TopBar wordmark', () => {
  beforeEach(() => i18n.changeLanguage('fi'));

  it('links an admin to the start page', async () => {
    server.use(authHandler(mockAdminUser));
    renderWithProviders(<TopBar />);

    expect(await screen.findByRole('link', { name: 'Osaan Ylläpito' })).toHaveAttribute(
      'href',
      '/'
    );
  });

  it('is only text to a user without the ADMIN role: there is nowhere for them to go', async () => {
    server.use(authHandler(mockRegularUser));
    renderWithProviders(
      <>
        <TopBar />
        <Answered />
      </>
    );
    await screen.findByText('answered');

    // The word would tell them that an admin UI exists
    expect(screen.getByText('Osaan')).toBeInTheDocument();
    expect(screen.queryByText('Ylläpito')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Osaan/ })).not.toBeInTheDocument();
  });
});
