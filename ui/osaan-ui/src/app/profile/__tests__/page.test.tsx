import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetProfileMockHandler, getGetProfileMockHandler500 } from '@/api/generated/competences/competences.msw';
import { getGetOwnEmployeeMockHandler, getGetOwnEmployeeMockHandler500 } from '@/api/generated/employees/employees.msw';
import ProfilePage from '@/app/profile/page';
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
  usePathname: () => '/profile',
}));

const record = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  keycloakId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  firstName: 'Mikko',
  lastName: 'Virtanen',
  email: 'mikko.virtanen@example.com',
};

describe('ProfilePage', () => {
  beforeEach(() => {
    // The session holds an older name than the record, which Keycloak refreshed on the way here
    session.current = {
      data: { user: { id: record.keycloakId, name: 'Mikko V.', email: 'mikko.old@example.com' } },
      isPending: false,
    };
    // A signed-in shell asks whether to show the manager links
    server.use(http.get('*/api/auth/manager', () => HttpResponse.json({ isManager: false })));
  });

  it("shows the employee record's name and email, the roles in words and the competences best first", async () => {
    server.use(
      getGetOwnEmployeeMockHandler({ employee: record, roles: ['MANAGER', 'USER'] }),
      getGetProfileMockHandler(mockCompetenceProfile)
    );

    renderWithProviders(<ProfilePage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Mikko Virtanen' })).toBeInTheDocument();
    expect(screen.getByText('mikko.virtanen@example.com')).toBeInTheDocument();
    expect(screen.queryByText('mikko.old@example.com')).not.toBeInTheDocument();

    expect(screen.getByText('Profiili')).toBeInTheDocument();

    const roles = screen.getByRole('region', { name: 'Roolisi' });
    expect(within(roles).getByText('Vain sinä näet')).toBeInTheDocument();
    expect(within(roles).getByText('Esimies')).toBeInTheDocument();
    expect(within(roles).getByText('Voit hakea osaajia ja tilata ilmoituksia uusista osaajista.')).toBeInTheDocument();
    expect(within(roles).getByText('Käyttäjä')).toBeInTheDocument();
    expect(within(roles).getByText('Voit tallentaa omat osaamisesi.')).toBeInTheDocument();
    expect(within(roles).queryByText('Ylläpitäjä')).not.toBeInTheDocument();
    expect(within(roles).getByText(/hallitaan kirjautumispalvelussa/)).toBeInTheDocument();

    const skillsRegion = await screen.findByRole('region', { name: 'Osaamiset' });
    expect(within(skillsRegion).getByRole('link', { name: 'Osaamiseni' })).toHaveAttribute('href', '/competences');
    const skills = within(skillsRegion).getAllByRole('listitem');
    expect(skills.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Java'),
      expect.stringContaining('TypeScript'),
    ]);
    expect(within(skills[0]).getByRole('img', { name: '4/5 Edistynyt' })).toBeInTheDocument();
    expect(within(skills[0]).getByText('Edistynyt')).toBeInTheDocument();
    expect(within(skillsRegion).getByText('Näkyy kaikille kirjautuneille')).toBeInTheDocument();
    expect(within(skillsRegion).queryByText('Et ole vielä tallentanut osaamisia')).not.toBeInTheDocument();
  });

  it('lists only the competences that have a name and a rating', async () => {
    server.use(
      getGetOwnEmployeeMockHandler({ employee: record, roles: ['USER'] }),
      getGetProfileMockHandler({
        employee: record,
        competences: [
          { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', skillName: 'Java', rating: 4 },
          { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', skillName: 'Rust' },
        ],
      })
    );

    renderWithProviders(<ProfilePage />);

    const skills = within(await screen.findByRole('region', { name: 'Osaamiset' }));
    expect(await skills.findByText('Java')).toBeInTheDocument();
    expect(skills.queryByText('Rust')).not.toBeInTheDocument();
  });

  it('marks the profile link in the user menu as the current page', async () => {
    const user = userEvent.setup();
    server.use(getGetOwnEmployeeMockHandler({ employee: record, roles: ['USER'] }));
    renderWithProviders(<ProfilePage />);

    await user.click(await screen.findByRole('button', { name: /Käyttäjävalikko/ }));

    const menu = screen.getByRole('group', { name: 'Käyttäjävalikko' });
    expect(within(menu).getByRole('link', { name: 'Profiili' })).toHaveAttribute('aria-current', 'page');
  });

  it("shows the session's name and email, and no skills, for a user who has no record yet", async () => {
    server.use(
      getGetOwnEmployeeMockHandler({ employee: null, roles: ['USER'] }),
      getGetProfileMockHandler({ employee: null, competences: [] })
    );

    renderWithProviders(<ProfilePage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Mikko V.' })).toBeInTheDocument();
    expect(screen.getByText('mikko.old@example.com')).toBeInTheDocument();
    expect(await screen.findByText('Et ole vielä tallentanut osaamisia')).toBeInTheDocument();
    const skills = within(screen.getByRole('region', { name: 'Osaamiset' }));
    expect(skills.getByText('Valitse osaamisia luettelosta ja tallenna profiilisi.')).toBeInTheDocument();
    expect(skills.getByRole('link', { name: 'Valitse osaamisia' })).toHaveAttribute('href', '/competences');
    // The note on where to edit belongs to a list of skills
    expect(skills.queryByRole('link', { name: 'Osaamiseni' })).not.toBeInTheDocument();
  });

  it('says so, and reads the record again on retry, when it cannot be read', async () => {
    const user = userEvent.setup();
    server.use(getGetOwnEmployeeMockHandler500());
    renderWithProviders(<ProfilePage />);

    await user.click(await screen.findByRole('button', { name: 'Yritä uudelleen' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Profiili' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Mikko V.' })).not.toBeInTheDocument();
    server.use(getGetOwnEmployeeMockHandler({ employee: record, roles: ['USER'] }));
    await user.click(await screen.findByRole('button', { name: 'Yritä uudelleen' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Mikko Virtanen' })).toBeInTheDocument();
  });

  it('says why no skills are shown, instead of that none are saved, when they cannot be read', async () => {
    server.use(getGetOwnEmployeeMockHandler({ employee: record, roles: ['USER'] }), getGetProfileMockHandler500());

    renderWithProviders(<ProfilePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Profiilin lataus epäonnistui');
    expect(screen.queryByText('Et ole vielä tallentanut osaamisia')).not.toBeInTheDocument();
  });

  it('says the skills are loading, instead of that none are saved, until they have come', async () => {
    server.use(
      getGetOwnEmployeeMockHandler({ employee: record, roles: ['USER'] }),
      getGetProfileMockHandler(async () => {
        await delay('infinite');
        return mockCompetenceProfile;
      })
    );

    renderWithProviders(<ProfilePage />);

    const skills = within(await screen.findByRole('region', { name: 'Osaamiset' }));
    expect(skills.getByRole('status')).toHaveTextContent('Ladataan…');
    expect(skills.queryByText('Et ole vielä tallentanut osaamisia')).not.toBeInTheDocument();
  });
});
