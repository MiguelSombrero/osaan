import { useContext, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { getCreateProjectMockHandler, getCreateProjectMockHandler409, getCreateProjectMockHandler500, getListProjectsMockHandler, getListProjectsMockHandler500 } from '@/api/generated/projects/projects.msw';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { ProjectFeedback, ProjectListFocus } from '@/components/projects/project-feedback';
import ProjectsPage from '../page';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ usePathname: () => '/projects', useRouter: () => ({ push }) }));
vi.mock('@/lib/auth/client', () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));

// jsdom does not implement modal dialogs.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};

const project = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  name: 'Ääni',
  description: 'Kuvaus',
  memberCount: 1,
  members: [{ employeeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', firstName: 'Jari', lastName: 'Mäkinen', allocation: 0 }],
};

describe('ProjectsPage', () => {
  it('sorts names in Finnish order and shows names and places, including a member at 0%', async () => {
    server.use(getListProjectsMockHandler([project, { ...project, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', name: 'Zeta', memberCount: 0, members: [] }]));
    renderWithProviders(<ProjectsPage />);
    const list = await screen.findByRole('list');
    expect(screen.getByRole('status')).toHaveTextContent('2 projektia');
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual([
      expect.stringMatching(/^Zeta.*0 \/ 10 paikkaa/),
      expect.stringMatching(/^Ääni.*Jari Mäkinen.*1 \/ 10 paikkaa/),
    ]);
  });

  it('focuses the heading once when asked, also over a list that failed to load', async () => {
    const user = userEvent.setup();
    server.use(getListProjectsMockHandler500());
    function AfterDeletion() {
      const listFocus = useContext(ProjectListFocus);
      const [shown, setShown] = useState(false);
      return (
        <>
          <button onClick={listFocus.request}>pyydä</button>
          <button onClick={() => setShown(!shown)}>vaihda</button>
          {shown && <ProjectsPage />}
        </>
      );
    }
    renderWithProviders(<ProjectFeedback><AfterDeletion /></ProjectFeedback>);
    const toggle = screen.getByRole('button', { name: 'vaihda' });

    // Not asked: the focus stays where it was
    await user.click(toggle);
    expect(screen.getByRole('heading', { name: 'Omat projektit' })).not.toHaveFocus();
    await user.click(toggle);

    await user.click(screen.getByRole('button', { name: 'pyydä' }));
    await user.click(toggle);
    expect(screen.getByRole('heading', { name: 'Omat projektit' })).toHaveFocus();

    // Left and opened again: nothing asks for the focus any more
    await user.click(toggle);
    await user.click(toggle);
    expect(screen.getByRole('heading', { name: 'Omat projektit' })).not.toHaveFocus();
  });

  it('announces an empty list and opens the saved project', async () => {
    const user = userEvent.setup();
    const create = vi.fn();
    const response = Promise.withResolvers<void>();
    server.use(getListProjectsMockHandler([]), getCreateProjectMockHandler(async ({ request }) => {
      create(await request.json());
      await response.promise;
      return project;
    }));
    renderWithProviders(<ProjectFeedback><ProjectsPage /></ProjectFeedback>);
    expect(await screen.findByText('Sinulla ei vielä ole projekteja.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Luo projekti' }));
    const dialog = screen.getByRole('dialog', { name: 'Uusi projekti' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Projektin nimi' }), ' Ääni ');
    await user.type(within(dialog).getByRole('textbox', { name: /Kuvaus/ }), 'Kuvaus');
    await user.click(within(dialog).getByRole('button', { name: 'Luo projekti' }));
    try {
      expect(await within(dialog).findByRole('button', { name: 'Tallennetaan projektia…' })).toBeDisabled();
      expect(within(dialog).getByRole('button', { name: 'Peruuta' })).toBeDisabled();
      expect(within(dialog).getByRole('status')).toHaveTextContent('Tallennetaan projektia…');
    } finally {
      response.resolve();
    }
    await screen.findByText('Projekti luotu.');
    expect(create).toHaveBeenCalledWith({ name: 'Ääni', description: 'Kuvaus' });
    expect(push).toHaveBeenCalledWith('/projects/' + project.id);
  });

  it('keeps the form open with the conflicting name and description', async () => {
    const user = userEvent.setup();
    server.use(getListProjectsMockHandler([]), getCreateProjectMockHandler409({
      type: 'urn:osaan:problem:project-name-duplicate', title: 'Conflict', status: 409,
    }));
    renderWithProviders(<ProjectsPage />);
    await user.click(screen.getByRole('button', { name: 'Luo projekti' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Uusi projekti' }));
    const name = dialog.getByRole('textbox', { name: 'Projektin nimi' });
    const description = dialog.getByRole('textbox', { name: /Kuvaus/ });
    await user.type(name, 'Ääni');
    await user.type(description, 'Säilytä tämä');
    await user.click(dialog.getByRole('button', { name: 'Luo projekti' }));
    expect(await dialog.findByText('Sinulla on jo samanniminen projekti. Valitse toinen nimi.')).toBeVisible();
    expect(name).toHaveValue('Ääni');
    expect(name).toHaveFocus();
    expect(description).toHaveValue('Säilytä tämä');
  });

  it('rejects a blank name and keeps the entered name on a failed save', async () => {
    const user = userEvent.setup();
    const attempted = vi.fn();
    server.use(getListProjectsMockHandler([]), getCreateProjectMockHandler500(() => {
      attempted();
      return { title: 'Internal Server Error', status: 500 };
    }));
    renderWithProviders(<ProjectsPage />);
    await user.click(screen.getByRole('button', { name: 'Luo projekti' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Uusi projekti' }));
    const name = dialog.getByRole('textbox', { name: 'Projektin nimi' });
    expect(name).toHaveFocus();
    const save = dialog.getByRole('button', { name: 'Luo projekti' });
    await user.click(save);
    expect(await dialog.findByText('Anna projektille nimi.')).toBeVisible();
    expect(attempted).not.toHaveBeenCalled();

    await user.type(name, 'Ääni');
    await user.click(save);
    expect(await dialog.findByText('Palvelussa tapahtui virhe. Yritä hetken kuluttua uudelleen.')).toBeVisible();
    expect(name).toHaveValue('Ääni');
    expect(save).toBeEnabled();
  });

  it('lets the manager retry a failed load', async () => {
    const user = userEvent.setup();
    server.use(getListProjectsMockHandler500());
    renderWithProviders(<ProjectsPage />);
    expect(await screen.findByRole('button', { name: 'Yritä uudelleen' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Projektien lataus epäonnistui.');
    server.use(getListProjectsMockHandler([project]));
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));
    expect(await screen.findByRole('link', { name: /Ääni/ })).toBeVisible();
  });
});
