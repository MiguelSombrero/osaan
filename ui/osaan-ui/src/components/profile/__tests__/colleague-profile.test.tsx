import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetColleagueProfileMockHandler,
  getGetColleagueProfileMockHandler404,
  getGetColleagueProfileMockHandler500,
} from '@/api/generated/competences/competences.msw';
import { getGetOwnEmployeeMockHandler } from '@/api/generated/employees/employees.msw';
import { ColleagueProfile } from '@/components/profile/colleague-profile';
import { renderWithProviders } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'me', name: 'Anna Aho' } }, isPending: false }),
    signIn: { social: vi.fn() },
    signOut: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/profile/x' }));

const colleagueId = 'aaaaaaaa-0000-4000-8000-000000000001';
const own = {
  id: 'aaaaaaaa-0000-4000-8000-000000000002',
  keycloakId: 'bbbbbbbb-0000-4000-8000-000000000002',
  firstName: 'Anna',
  lastName: 'Aho',
  email: 'anna@example.com',
};
const colleague = {
  firstName: 'Liisa',
  lastName: 'Laine',
  email: 'liisa@example.com',
  competences: [
    { id: 'cccccccc-0000-4000-8000-000000000001', skillName: 'Docker', rating: 2 },
    { id: 'cccccccc-0000-4000-8000-000000000002', skillName: 'Java', rating: 5 },
  ],
};

describe('ColleagueProfile', () => {
  beforeEach(() => {
    server.use(
      http.get('*/api/auth/manager', () => HttpResponse.json({ isManager: false })),
      getGetOwnEmployeeMockHandler({ employee: own, roles: ['ADMIN', 'MANAGER', 'USER'] })
    );
  });

  it("shows the colleague's name, email and competences best first, with no roles and nothing to edit", async () => {
    server.use(getGetColleagueProfileMockHandler(colleague));

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Liisa Laine' })).toBeInTheDocument();
    expect(screen.getByText('liisa@example.com')).toBeInTheDocument();
    const skills = within(screen.getByRole('region', { name: 'Osaamiset' }));
    expect(skills.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Java'),
      expect.stringContaining('Docker'),
    ]);
    const main = within(screen.getByRole('main'));
    expect(main.queryByRole('heading', { name: 'Roolisi' })).not.toBeInTheDocument();
    expect(main.queryAllByRole('link')).toEqual([]);
  });

  it('says it is loading, and nothing else, until the profile has come', async () => {
    server.use(
      getGetColleagueProfileMockHandler(async () => {
        await delay('infinite');
        return colleague;
      })
    );

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain('Ladataan…');
    expect(screen.queryByText('Henkilöä ei löytynyt')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yritä uudelleen' })).not.toBeInTheDocument();
  });

  it('says that a colleague with no competences has none, also to a user with no record of their own', async () => {
    server.use(
      getGetOwnEmployeeMockHandler({ employee: null, roles: ['USER'] }),
      getGetColleagueProfileMockHandler({ ...colleague, competences: [] })
    );

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByText('Ei tallennettuja osaamisia.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Valitse osaamisia' })).not.toBeInTheDocument();
  });

  it('says that nobody is at the address of an unknown person', async () => {
    server.use(getGetColleagueProfileMockHandler404());

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Henkilöä ei löytynyt' })).toBeInTheDocument();
    expect(screen.getByText('Tässä osoitteessa ei ole kenenkään profiilia.')).toBeInTheDocument();
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain('Henkilöä ei löytynyt');
    expect(screen.queryByRole('button', { name: 'Yritä uudelleen' })).not.toBeInTheDocument();
  });

  it('lists only the competences that have a name and a rating', async () => {
    server.use(
      getGetColleagueProfileMockHandler({
        ...colleague,
        competences: [...colleague.competences, { id: 'cccccccc-0000-4000-8000-000000000003', skillName: 'Rust' }],
      })
    );

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByText('Java')).toBeInTheDocument();
    expect(screen.queryByText('Rust')).not.toBeInTheDocument();
  });

  it('takes an answer without a name for a failed load', async () => {
    server.use(getGetColleagueProfileMockHandler({ email: colleague.email, competences: [] }));

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByRole('button', { name: 'Yritä uudelleen' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Profiili' })).toBeInTheDocument();
  });

  it('says the same of an address that is no id, without asking the service', async () => {
    const asked = vi.fn();
    server.use(
      http.get('*/api/competences/employees/:id', () => {
        asked();
        return HttpResponse.json(colleague);
      })
    );

    renderWithProviders(<ColleagueProfile employeeId="nobody" />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Henkilöä ei löytynyt' })).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('says so when the profile cannot be read, and reads it again on retry', async () => {
    const user = userEvent.setup();
    server.use(getGetColleagueProfileMockHandler500());
    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    const retry = await screen.findByRole('button', { name: 'Yritä uudelleen' });
    expect(screen.queryByText('Henkilöä ei löytynyt')).not.toBeInTheDocument();
    server.use(getGetColleagueProfileMockHandler(colleague));
    await user.click(retry);

    expect(await screen.findByRole('heading', { level: 1, name: 'Liisa Laine' })).toBeInTheDocument();
  });

  it('shows their own address as colleagues see it, with a link to their profile', async () => {
    server.use(getGetColleagueProfileMockHandler({ ...colleague, firstName: 'Anna', lastName: 'Aho' }));

    renderWithProviders(<ColleagueProfile employeeId={own.id.toUpperCase()} />);

    const main = within(screen.getByRole('main'));
    expect(await main.findByRole('link', { name: 'Avaa oma profiilisi' })).toHaveAttribute('href', '/profile');
    expect(main.getByText('Näin kollegat näkevät profiilisi.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Roolisi' })).not.toBeInTheDocument();
  });
});
