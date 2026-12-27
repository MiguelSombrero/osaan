import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/layout/app-shell';
import { authClient } from '@/lib/auth/client';
import { renderWithProviders } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const session = vi.hoisted(() => ({
  current: { data: null, isPending: false } as { data: unknown; isPending: boolean; error?: { status: number } },
}));

vi.mock('@/lib/auth/redirect', () => ({ setSigningOut: vi.fn(), redirectToSignIn: vi.fn() }));

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => session.current,
    signIn: { social: vi.fn() },
    signOut: vi.fn(async () => ({ error: null })),
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/competences',
}));

// jsdom has no modal <dialog>
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute('open');
};

const liisa = {
  data: { user: { id: 'liisa', name: 'Liisa Laine', email: 'liisa.laine@example.com' } },
  isPending: false,
};

/** Answers the manager check, and resolves once the page has had the answer */
function answerManagerAccess(isManager: boolean): () => Promise<void> {
  const answered = vi.fn();
  server.use(
    http.get('*/api/auth/manager', () => {
      answered();
      return HttpResponse.json({ isManager });
    })
  );
  return async () => {
    await waitFor(() => expect(answered).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  };
}

const renderShell = () => renderWithProviders(<AppShell>content</AppShell>);

describe('AppShell', () => {
  beforeEach(() => {
    session.current = liisa;
  });

  it('hides account controls on a session failure', () => {
    session.current = { data: null, isPending: false, error: { status: 503 } };
    renderShell();
    expect(screen.queryByRole('button', { name: /Käyttäjävalikko/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirjaudu sisään' })).not.toBeInTheDocument();
  });

  it('keeps manager links until a retry confirms a changed role', async () => {
    answerManagerAccess(true);
    renderShell();
    await screen.findAllByRole('link', { name: 'Projektit' });
    const failed = vi.fn(() => HttpResponse.json({ isManager: false }, { status: 503 }));
    server.use(http.get('*/api/auth/manager', failed));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      focusManager.setFocused(undefined);
    });
    await waitFor(() => expect(failed).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    answerManagerAccess(false);
    expect(screen.getAllByRole('link', { name: 'Projektit' }).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryAllByRole('link', { name: 'Projektit' })).toHaveLength(0), { timeout: 3000 });
  });

  it('reports a rejected sign-out', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    vi.mocked(authClient.signOut).mockRejectedValueOnce(new Error());
    renderShell();
    await user.click(screen.getByRole('button', { name: /Käyttäjävalikko/ }));
    await user.click(screen.getByRole('button', { name: 'Kirjaudu ulos' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Uloskirjautuminen epäonnistui'));
  });

  it('gives a plain user no manager link, in the bars, the menu or the footer', async () => {
    const user = userEvent.setup();
    const answered = answerManagerAccess(false);
    renderShell();

    await answered();
    await user.click(screen.getByRole('button', { name: 'Valikko' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Osaamiseni' })).not.toHaveLength(0);
    expect(screen.queryByRole('link', { name: 'Etsi osaajia' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Projektit' })).not.toBeInTheDocument();
  });

  it('gives a manager the manager links', async () => {
    const user = userEvent.setup();
    const answered = answerManagerAccess(true);
    renderShell();

    await answered();
    await user.click(screen.getByRole('button', { name: 'Valikko' }));

    // Top bar, bottom bar, menu sheet and footer
    expect(screen.getAllByRole('link', { name: 'Etsi osaajia' })).toHaveLength(4);
    const projects = screen.getAllByRole('link', { name: 'Projektit' });
    expect(projects).toHaveLength(4);
    for (const link of projects) expect(link).toHaveAttribute('href', '/projects');
    const sheet = within(screen.getByRole('dialog')).getByRole('navigation', { name: 'Valikko' });
    expect(within(sheet).getAllByRole('link').map((link) => link.textContent)).toEqual(['Etusivu', 'Osaamiseni', 'Etsi osaajia', 'Projektit']);
  });

  it('marks the current page in every navigation, and no other link', async () => {
    const user = userEvent.setup();
    const answered = answerManagerAccess(true);
    renderShell();

    await answered();
    await user.click(screen.getByRole('button', { name: 'Valikko' }));

    // Top bar and bottom bar, the menu sheet, the footer
    const navigations = [
      ...screen.getAllByRole('navigation', { name: 'Päävalikko' }),
      within(screen.getByRole('dialog')).getByRole('navigation', { name: 'Valikko' }),
      screen.getByRole('navigation', { name: 'Alatunniste' }),
    ];
    expect(navigations).toHaveLength(4);
    for (const navigation of navigations) {
      expect(within(navigation).getByRole('link', { current: 'page' })).toHaveAccessibleName('Osaamiseni');
    }
  });

  it('closes the phone menu from its close button and from the backdrop, not from inside it', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    renderShell();
    const open = () => user.click(screen.getByRole('button', { name: 'Valikko' }));

    await open();
    await user.click(within(screen.getByRole('dialog', { name: 'Valikko' })).getByText('Liisa Laine'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // A click on the backdrop reaches the dialog element itself
    await user.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await open();
    await user.click(screen.getByRole('button', { name: 'Sulje valikko' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the signed-in user in the user menu, which Escape closes', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    renderShell();
    const button = screen.getByRole('button', { name: 'LL, Käyttäjävalikko, Liisa Laine' });

    await user.click(button);
    const menu = screen.getByRole('group', { name: 'Käyttäjävalikko' });
    expect(within(menu).getByText('Liisa Laine')).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu).getByRole('button', { name: 'Suomi', pressed: true })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'English', pressed: false })).toBeInTheDocument();

    await user.tab();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('group', { name: 'Käyttäjävalikko' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  // Next does not remount the shell for a link to the page the user is already on
  it('closes the user menu when its profile link is followed', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    renderShell();

    await user.click(screen.getByRole('button', { name: /Käyttäjävalikko/ }));
    const menu = within(screen.getByRole('group', { name: 'Käyttäjävalikko' }));
    const link = menu.getByRole('link', { name: 'Profiili' });
    expect(link).toHaveAttribute('href', '/profile');
    // The page here is another one
    expect(link).not.toHaveAttribute('aria-current');
    // Only a link closes it
    await user.click(menu.getByRole('button', { name: 'Suomi' }));
    expect(screen.getByRole('group', { name: 'Käyttäjävalikko' })).toBeInTheDocument();
    await user.click(link);

    expect(screen.queryByRole('group', { name: 'Käyttäjävalikko' })).not.toBeInTheDocument();
  });

  // Left open, it would cover what the focus moves to (WCAG 2.4.11)
  it('closes the user menu when focus moves on, and leaves focus alone after that', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    renderShell();

    await user.click(screen.getByRole('button', { name: /Käyttäjävalikko/ }));
    const menu = screen.getByRole('group', { name: 'Käyttäjävalikko' });
    const last = within(menu).getByRole('button', { name: 'Kirjaudu ulos' });
    act(() => last.focus());
    await user.tab();

    expect(menu).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /Käyttäjävalikko/ })).not.toHaveFocus();
  });

  // Safari does not focus a clicked button, so a blur would not be heard there
  it('closes the user menu on a click outside it', async () => {
    const user = userEvent.setup();
    answerManagerAccess(false);
    renderShell();

    await user.click(screen.getByRole('button', { name: /Käyttäjävalikko/ }));
    await user.click(screen.getByText('Osaan — Osaamisen hallinta'));

    expect(screen.queryByRole('group', { name: 'Käyttäjävalikko' })).not.toBeInTheDocument();
  });

  it('offers a signed-out visitor sign-in and no navigation', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    renderShell();

    expect(screen.getByRole('button', { name: 'Kirjaudu sisään' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Valikko' })).not.toBeInTheDocument();

    vi.mocked(authClient.signIn.social).mockRejectedValueOnce(new Error());
    await user.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Kirjautuminen epäonnistui'));
    expect(authClient.signIn.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/' });
    vi.mocked(authClient.signIn.social).mockImplementationOnce(() => new Promise<never>(() => {}));
    await user.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers no sign-in while the session is still loading, so none flashes at a signed-in user', () => {
    session.current = { data: null, isPending: true };
    renderShell();

    expect(screen.queryByRole('button', { name: 'Kirjaudu sisään' })).not.toBeInTheDocument();
  });
});
