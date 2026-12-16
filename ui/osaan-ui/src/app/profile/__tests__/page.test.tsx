import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetProfileMockHandler } from '@/api/generated/competences/competences.msw';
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

    const roles = screen.getByRole('region', { name: 'Roolisi' });
    expect(within(roles).getByText('Esimies')).toBeInTheDocument();
    expect(within(roles).getByText('Käyttäjä')).toBeInTheDocument();
    expect(within(roles).queryByText('Ylläpitäjä')).not.toBeInTheDocument();

    const skillsRegion = await screen.findByRole('region', { name: 'Osaamiset' });
    expect(within(skillsRegion).getByRole('link', { name: 'Osaamiseni' })).toHaveAttribute('href', '/competences');
    const skills = within(skillsRegion).getAllByRole('listitem');
    expect(skills.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Java'),
      expect.stringContaining('TypeScript'),
    ]);
    expect(within(skills[0]).getByRole('img', { name: '4/5 Edistynyt' })).toBeInTheDocument();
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
    expect(screen.getByRole('link', { name: 'Valitse osaamisia' })).toHaveAttribute('href', '/competences');
  });

  it('says so, and offers a retry, when the record cannot be read', async () => {
    server.use(getGetOwnEmployeeMockHandler500());

    renderWithProviders(<ProfilePage />);

    expect(await screen.findByRole('button', { name: 'Yritä uudelleen' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Mikko V.' })).not.toBeInTheDocument();
  });
});
