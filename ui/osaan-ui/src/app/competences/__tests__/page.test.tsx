import { notifyManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getCreateCompetencesMockHandler,
  getCreateCompetencesMockHandler404,
  getCreateCompetencesMockHandler503,
  getDeleteCompetenceMockHandler,
  getGetProfileMockHandler,
  getGetProfileMockHandler500,
} from '@/api/generated/competences/competences.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import CompetencesPage from '@/app/competences/page';
import { renderWithProviders } from '@/test/renderWithProviders';
import { mockCompetenceProfile } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';

const session = vi.hoisted(() => ({
  current: { data: null as unknown, isPending: false },
}));

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => session.current,
    signIn: { social: vi.fn() },
    signOut: vi.fn(),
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
  this.dispatchEvent(new Event('close'));
};

// What a browser does for Escape: a cancelable `cancel`, then, unless it was cancelled, a close
function pressEscape(dialog: HTMLElement) {
  const cancel = new Event('cancel', { cancelable: true });
  dialog.dispatchEvent(cancel);
  if (!cancel.defaultPrevented) (dialog as HTMLDialogElement).close();
}

const catalogueOf = (name: string) =>
  getGetSkillsMockHandler({
    skills: [{ id: '00000000-0000-4000-8000-000000000150', name, approved: true, source: 'ADMIN' as const }],
    page: 0, size: 12, totalElements: 1, totalPages: 1, first: true, last: true,
  });

describe('CompetencesPage', () => {
  const requested = vi.fn();

  beforeEach(() => {
    requested.mockReset();
    server.use(
      getGetProfileMockHandler(() => {
        requested();
        return mockCompetenceProfile;
      })
    );
  });

  afterEach(() => notifyManager.setScheduler((notify) => setTimeout(notify, 0)));

  // A local run with sign-in off: the services decide whose profile it is
  it('loads the profile when nobody is signed in', async () => {
    session.current = { data: null, isPending: false };

    renderWithProviders(<CompetencesPage />);

    const profile = screen.getByRole('region', { name: 'Osaamisesi' });
    await waitFor(() => expect(requested).toHaveBeenCalled());
    expect(await within(profile).findByText('Java')).toBeInTheDocument();
  });

  // The BFF takes the user from the session cookie; the page has no id to wait for
  it('asks for the profile without waiting for the session', async () => {
    session.current = { data: null, isPending: true };

    renderWithProviders(<CompetencesPage />);

    const profile = screen.getByRole('region', { name: 'Osaamisesi' });
    expect(await within(profile).findByText('Java')).toBeInTheDocument();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  // The catalogue lists 12 skills a page; the dialog cannot look a skill up in "the first 100"
  it('names a selected skill in the save dialog, however far down the catalogue it is', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    const requestedSizes: string[] = [];
    server.use(
      getGetSkillsMockHandler(({ request }) => {
        const size = new URL(request.url).searchParams.get('size') ?? '';
        requestedSizes.push(size);
        const skills = size === '100' ? [{ id: '00000000-0000-4000-8000-000000000001', name: 'Java', approved: true, source: 'ADMIN' as const }] : [{ id: '00000000-0000-4000-8000-000000000150', name: 'Zig', approved: true, source: 'ADMIN' as const }];
        return { skills, page: 0, size: Number(size), totalElements: skills.length, totalPages: 1, first: true, last: true };
      })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: /Zig/ }));
    const levels = screen.getByRole('group', { name: 'Arvioi Zig' });
    await user.click(within(levels).getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Zig')).toBeInTheDocument();
    expect(requestedSizes).not.toContain('100');
  });

  // On a phone the panel is not on the page: it opens over it from the title band
  it('opens your competences from the title band and gives focus back on close', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    renderWithProviders(<CompetencesPage />);
    const opener = await screen.findByRole('button', { name: 'Osaamisesi (2)' });

    await user.click(opener);
    const sheet = screen.getByRole('dialog', { name: 'Osaamisesi' });
    expect(within(sheet).getByText('Java')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Sulje ikkuna' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  // What is behind an open dialog is not announced
  it('announces a re-rating inside the open sheet', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('button', { name: 'Osaamisesi (2)' }));
    const sheet = screen.getByRole('dialog');
    await user.click(within(sheet).getAllByRole('button', { name: 'Aloittelija' })[0]);

    await waitFor(() =>
      expect(within(sheet).getByRole('status')).toHaveTextContent('Java päivitetty tasoksi Aloittelija')
    );
  });

  it('announces why the selection could not be saved', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    server.use(
      catalogueOf('Zig'),
      getCreateCompetencesMockHandler503({ title: 'Service Unavailable', status: 503 })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: 'Zig' }));
    await user.click(screen.getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Tallenna profiili' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Palvelu ei ole juuri nyt käytettävissä. Yritä hetken kuluttua uudelleen.'
    );
  });

  it('keeps the save dialog open, and the selection as it was, until the save ends', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    let finishSave: () => void = () => {};
    const saveEnds = new Promise<void>((resolve) => {
      finishSave = resolve;
    });
    server.use(
      catalogueOf('Zig'),
      getCreateCompetencesMockHandler(async () => {
        await saveEnds;
        return [];
      })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: 'Zig' }));
    await user.click(screen.getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));
    const dialog = await screen.findByRole('dialog');
    // The request starts before React Query says so (a zero-delay timer): Escape must not get in between
    const held: (() => void)[] = [];
    notifyManager.setScheduler((notify) => held.push(notify));
    await user.click(within(dialog).getByRole('button', { name: 'Tallenna profiili' }));
    act(() => pressEscape(dialog));
    expect(screen.queryByRole('dialog')).toBeInTheDocument();
    notifyManager.setScheduler((notify) => setTimeout(notify, 0));
    held.forEach((notify) => notify());
    await within(dialog).findByRole('button', { name: 'Tallennetaan…' });

    pressEscape(dialog);
    await user.click(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Sulje ikkuna' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(dialog).getByText('Zig')).toBeInTheDocument();

    finishSave();

    expect(await screen.findByText('Profiili tallennettu')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the selection when the save fails, and the dialog open with the reason', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    server.use(
      catalogueOf('Zig'),
      getCreateCompetencesMockHandler503({ title: 'Service Unavailable', status: 503 })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: 'Zig' }));
    await user.click(screen.getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Tallenna profiili' }));
    await within(dialog).findByRole('alert');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    pressEscape(dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: 'Zig' })).toBeChecked();
  });

  // Rejected by an admin after it was chosen: left selected, no save would ever succeed
  it('takes a skill that has left the catalogue off the selection and says so', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    const zag = { id: '00000000-0000-4000-8000-000000000151', name: 'Zag', approved: true, source: 'ADMIN' as const };
    server.use(
      getGetSkillsMockHandler({
        skills: [{ id: '00000000-0000-4000-8000-000000000150', name: 'Zig', approved: true, source: 'ADMIN' as const }, zag],
        page: 0, size: 12, totalElements: 2, totalPages: 1, first: true, last: true,
      }),
      getCreateCompetencesMockHandler404({ title: 'Not Found', status: 404 }),
      http.get('*/api/skills/by-name', ({ request }) =>
        new URL(request.url).searchParams.get('name') === 'Zag'
          ? HttpResponse.json(zag)
          : HttpResponse.json({ title: 'Not Found', status: 404 }, { status: 404 })
      )
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: 'Zig' }));
    await user.click(screen.getByRole('checkbox', { name: 'Zag' }));
    for (const rating of screen.getAllByRole('button', { name: /3 — Osaava/ })) await user.click(rating);
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Tallenna profiili' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('poistettiin valinnasta: Zig');
    expect(screen.getByRole('checkbox', { name: 'Zig' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Zag' })).toBeChecked();
  });

  it('says the selection was saved, and empties it', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    server.use(catalogueOf('Zig'));
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: 'Zig' }));
    await user.click(screen.getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tallenna profiili' }));

    expect(await screen.findByText('Profiili tallennettu')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Zig' })).not.toBeChecked();
    // The phone's load alert is for a profile that did not load
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('marks the catalogue skills you already have', async () => {
    session.current = { data: null, isPending: false };
    server.use(catalogueOf('Java'));
    renderWithProviders(<CompetencesPage />);

    const java = await screen.findByRole('checkbox', { name: 'Java' });

    await waitFor(() => expect(java).toHaveAccessibleDescription('Osaamisissasi: Edistynyt'));
  });

  // On a phone the panel, which says more, is behind a button
  it('says above the catalogue that your competences could not be loaded', async () => {
    session.current = { data: null, isPending: false };
    server.use(getGetProfileMockHandler500({ title: 'Internal Server Error', status: 500 }));
    renderWithProviders(<CompetencesPage />);

    await waitFor(() =>
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain('Profiilin lataus epäonnistui')
    );
  });

  it('removes the competence whose button was pressed, and says which', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    const removed: string[] = [];
    server.use(
      getDeleteCompetenceMockHandler(({ params }) => {
        removed.push(String(params.id));
      })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click((await screen.findAllByRole('button', { name: /Poista .+/ }))[0]);
    await user.click(screen.getByRole('button', { name: 'Poista' }));

    expect(await screen.findByText('Java poistettu')).toBeInTheDocument();
    expect(removed).toEqual([mockCompetenceProfile.competences[0].id]);
  });
});
