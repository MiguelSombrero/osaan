import { describe, expect, it, vi } from 'vitest';
import {
  getAddMemberMockHandler, getAddMemberMockHandler409, getAvailabilityMockHandler,
  getChangeAllocationMockHandler, getDeleteProjectMockHandler, getGetProjectMockHandler, getGetProjectMockHandler404,
  getGetProjectMockHandler500, getRemoveMemberMockHandler,
} from '@/api/generated/projects/projects.msw';
import { getGetEmployeeCompetencesMockHandler } from '@/api/generated/competences/competences.msw';
import { getFindEmployeesByNameMockHandler } from '@/api/generated/employees/employees.msw';
import type { ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { ProjectDetail } from '@/components/projects/project-detail';
import { renderWithProviders, screen, userEvent, waitFor, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ usePathname: () => '/projects/id', useRouter: () => ({ replace }) }));
vi.mock('@/lib/auth/client', () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));

// jsdom does not implement modal dialogs.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

const candidate = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', firstName: 'Liisa', lastName: 'Laine', email: 'liisa@example.com',
};
const empty = { id, name: 'Tyhjä projekti', memberCount: 0, members: [] };

async function selectCandidate(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Lisää nimellä' }));
  const dialog = within(screen.getByRole('dialog'));
  await user.type(dialog.getByRole('searchbox', { name: 'Työntekijän nimi' }), 'Liisa');
  expect(await dialog.findByText(candidate.email)).toBeVisible();
  expect(await dialog.findByText('React')).toBeVisible();
  await user.click(dialog.getByRole('button', { name: 'Valitse Liisa Laine' }));
  await waitFor(() => expect(dialog.getByRole('combobox', { name: 'Allokaatio' })).toBeEnabled());
  return dialog;
}

const candidateMocks = () => [
  getFindEmployeesByNameMockHandler([candidate]),
  getGetEmployeeCompetencesMockHandler([{
    employeeId: candidate.id, competences: [{ id, skillName: 'React', rating: 5 }],
  }]),
];

describe('ProjectDetail', () => {
  it('shows the saved name, description, member and allocation', async () => {
    server.use(getGetProjectMockHandler({
      id, name: 'Projektin A', description: 'Tallennettu kuvaus', memberCount: 1,
      members: [{ employeeId: id, firstName: 'Jari', lastName: 'Mäkinen', allocation: 100 }],
    }));
    renderWithProviders(<ProjectDetail id={id} />);
    expect(await screen.findByRole('heading', { name: 'Projektin A' })).toBeVisible();
    expect(screen.getByText('Tallennettu kuvaus')).toBeVisible();
    expect(screen.getByText('Jari Mäkinen')).toBeVisible();
    expect(screen.getByText(/^100\s%$/)).toBeVisible();
  });

  it('refreshes availability after a refusal and preserves the attempted allocation', async () => {
    const user = userEvent.setup();
    let free = 100;
    server.use(
      getAvailabilityMockHandler(() => [{ employeeId: candidate.id, free }]),
      getGetProjectMockHandler(empty),
      ...candidateMocks(),
      getAddMemberMockHandler409(() => {
        free = 40;
        return { type: 'urn:osaan:problem:allocation-capacity-exceeded', status: 409, title: 'Conflict' };
      }),
    );
    renderWithProviders(<ProjectDetail id={id} />);
    const dialog = await selectCandidate(user);
    const allocation = dialog.getByRole('combobox', { name: 'Allokaatio' });
    await user.selectOptions(allocation, '50');
    await user.click(dialog.getByRole('button', { name: 'Lisää projektiin' }));
    expect(await dialog.findByText(/Vapaana on 40/)).toBeVisible();
    expect(allocation).toHaveValue('50');
    expect(dialog.getByRole('option', { name: /^60/ })).toBeDisabled();
  });

  it('adds and removes a person, refreshing the roster after each write', async () => {
    const user = userEvent.setup();
    let project: ProjectResponse = empty;
    server.use(
      getAvailabilityMockHandler([{ employeeId: candidate.id, free: 100 }]),
      getGetProjectMockHandler(() => project),
      ...candidateMocks(),
      getAddMemberMockHandler(async ({ request }) => {
        const { allocation } = await request.json() as { allocation: number };
        project = { ...project, memberCount: 1, members: [{
          employeeId: candidate.id, firstName: candidate.firstName, lastName: candidate.lastName, allocation,
        }] };
        return { employeeId: candidate.id, allocation };
      }),
      getRemoveMemberMockHandler(() => { project = empty; }),
    );
    renderWithProviders(<ProjectDetail id={id} />);
    const dialog = await selectCandidate(user);
    await user.selectOptions(dialog.getByRole('combobox', { name: 'Allokaatio' }), '60');
    await user.click(dialog.getByRole('button', { name: 'Lisää projektiin' }));
    const person = await screen.findByRole('button', { name: 'Poista Liisa Laine' });
    expect(screen.getByText(/^60\s%$/)).toBeVisible();
    await user.click(person);
    expect(await screen.findByText('Projektissa ei ole vielä jäseniä.')).toBeVisible();
  });

  it('disables adding to a full roster', async () => {
    const members = Array.from({ length: 10 }, (_, index) => ({
      employeeId: id.slice(0, -2) + String(index).padStart(2, '0'), firstName: 'Liisa', lastName: String(index),
      allocation: 0,
    }));
    server.use(getGetProjectMockHandler({ ...empty, memberCount: members.length, members }));
    renderWithProviders(<ProjectDetail id={id} />);
    expect(await screen.findByRole('button', { name: 'Lisää nimellä' })).toBeDisabled();
    expect(screen.getByText('Projekti on täynnä. Poista jäsen ennen kuin lisäät uuden.')).toBeVisible();
  });

  it('credits the current assignment and offers allocations in ten-point steps', async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    const member = { employeeId: candidate.id, firstName: 'Liisa', lastName: 'Laine', allocation: 30 };
    server.use(
      getAvailabilityMockHandler([{ employeeId: member.employeeId, free: 40 }]),
      getGetProjectMockHandler({ ...empty, memberCount: 1, members: [member] }),
      getChangeAllocationMockHandler(async ({ request }) => {
        const { allocation } = await request.json() as { allocation: number };
        update(allocation);
        return { employeeId: member.employeeId, allocation };
      }),
    );
    renderWithProviders(<ProjectDetail id={id} />);
    await user.click(await screen.findByRole('button', { name: 'Muokkaa henkilön Liisa Laine allokaatiota' }));
    const allocation = screen.getByRole('combobox', { name: 'Allokaatio' });
    await waitFor(() => expect(allocation).toBeEnabled());
    expect(allocation).toHaveValue('30');
    expect(within(allocation).getAllByRole('option').map((option) => (option as HTMLOptionElement).value))
      .toEqual(['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100']);
    expect(within(allocation).getByRole('option', { name: /^80/ })).toBeDisabled();
    await user.selectOptions(allocation, '70');
    await user.click(screen.getByRole('button', { name: 'Tallenna' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(70));
  });

  it('only deletes after confirmation and returns to the list', async () => {
    const user = userEvent.setup();
    const deleted = vi.fn();
    server.use(getGetProjectMockHandler(empty), getDeleteProjectMockHandler(deleted));
    renderWithProviders(<ProjectDetail id={id} />);
    const opener = await screen.findByRole('button', { name: 'Poista projekti' });
    await user.click(opener);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Peruuta' }));
    expect(deleted).not.toHaveBeenCalled();
    await user.click(opener);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Poista projekti' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/projects'));
    expect(deleted).toHaveBeenCalledOnce();
  });

  it('shows the standard not-found page for a missing or inaccessible project', async () => {
    server.use(getGetProjectMockHandler404());
    renderWithProviders(<ProjectDetail id={id} />);
    expect(await screen.findByRole('heading', { name: 'Sivua ei löydy' })).toBeVisible();
  });

  it('retries a failed load and shows empty project details when the retry succeeds', async () => {
    const user = userEvent.setup();
    server.use(getGetProjectMockHandler500());
    renderWithProviders(<ProjectDetail id={id} />);
    const retry = await screen.findByRole('button', { name: 'Yritä uudelleen' });
    expect(screen.getByRole('status')).toHaveTextContent('Projektin lataus epäonnistui.');
    server.use(getGetProjectMockHandler({ id, name: 'Tyhjä projekti', memberCount: 0, members: [] }));
    await user.click(retry);
    expect(await screen.findByRole('heading', { name: 'Tyhjä projekti' })).toBeVisible();
    expect(screen.getByText('Projektilla ei ole kuvausta.')).toBeVisible();
    expect(screen.getByText('Projektissa ei ole vielä jäseniä.')).toBeVisible();
  });
});
