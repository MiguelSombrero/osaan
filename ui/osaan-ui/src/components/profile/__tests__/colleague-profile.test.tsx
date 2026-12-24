import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetColleagueProfileMockHandler,
  getGetColleagueProfileMockHandler404,
  getGetColleagueProfileMockHandler500,
  getGetRatingHistoryMockHandler,
  getGetRatingHistoryMockHandler500,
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

  describe("a manager's view of the rating history", () => {
    const [docker, java] = colleague.competences;
    const at = (day: string) => `${day}T12:00:00Z`;
    const row = (skill: string) => screen.findByRole('button', { name: new RegExp(`^${skill}`) });

    beforeEach(() => {
      server.use(
        http.get('*/api/auth/manager', () => HttpResponse.json({ isManager: true })),
        getGetColleagueProfileMockHandler(colleague)
      );
    });

    it('tells a rise by the last change, says when a run of rises, and opens the whole history newest first', async () => {
      server.use(getGetRatingHistoryMockHandler([{
        competenceId: java.id,
        ratings: [
          { rating: 2, ratedAt: null },
          { rating: 3, ratedAt: at('2026-04-24') },
          // Already the next day in Finland
          { rating: 5, ratedAt: '2026-11-23T22:30:00Z' },
        ],
      }]));
      const user = userEvent.setup();

      renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

      const javaRow = await row('Java');
      expect(javaRow).toHaveAccessibleName(/Nousi 3 → 5, useita nousuja peräkkäin.*marraskuussa 2026/);
      expect(javaRow).toHaveAttribute('aria-expanded', 'false');
      await user.click(javaRow);
      const history = within(screen.getByRole('list', { name: 'Java: muutoshistoria' }));
      expect(history.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Nousi: 5/5 Asiantuntija24.11.2026',
        'Nousi: 3/5 Osaava24.4.2026',
        'Alkutaso: 2/5 Tuttuennen historian tallennusta',
      ]);
    });

    it('tells a decline as plainly as a rise, a single change as no run, and an unchanged skill as such', async () => {
      server.use(getGetRatingHistoryMockHandler([
        { competenceId: java.id, ratings: [{ rating: 5, ratedAt: at('2026-10-02') }] },
        { competenceId: docker.id, ratings: [{ rating: 3, ratedAt: null }, { rating: 2, ratedAt: at('2026-09-15') }] },
      ]));

      renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

      const dockerRow = await row('Docker');
      expect(dockerRow).toHaveAccessibleName(/Laski 3 → 2.*syyskuussa 2026/);
      expect(dockerRow).not.toHaveAccessibleName(/peräkkäin/);
      expect(await row('Java')).toHaveAccessibleName(/Ei muutoksia/);
    });

    it('says when a run of falls, and not when the last change turned', async () => {
      server.use(getGetRatingHistoryMockHandler([
        { competenceId: java.id, ratings: [{ rating: 5, ratedAt: null }, { rating: 4, ratedAt: at('2026-05-02') }, { rating: 3, ratedAt: at('2026-09-02') }] },
        { competenceId: docker.id, ratings: [{ rating: 2, ratedAt: null }, { rating: 4, ratedAt: at('2026-05-02') }, { rating: 3, ratedAt: at('2026-09-02') }] },
      ]));
      const user = userEvent.setup();

      renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

      expect(await row('Java')).toHaveAccessibleName(/Laski 4 → 3, useita laskuja peräkkäin/);
      expect(await row('Docker')).not.toHaveAccessibleName(/peräkkäin/);
      await user.click(await row('Java'));
      const history = within(screen.getByRole('list', { name: 'Java: muutoshistoria' }));
      expect(history.getAllByRole('listitem')[0]).toHaveTextContent('Laski: 3/5');
    });

    it('draws no skill before it knows whether the history shows, so no row changes after', async () => {
      server.use(
        http.get('*/api/auth/manager', async () => {
          await delay(50);
          return HttpResponse.json({ isManager: true });
        }),
        getGetRatingHistoryMockHandler([])
      );

      renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

      expect(await screen.findByRole('region', { name: 'Osaamiset' })).toHaveTextContent('Muutoshistorian näkevät hän itse ja esimiehet.');
    });

    it('keeps the skills when the history cannot be read, and says so', async () => {
      server.use(getGetRatingHistoryMockHandler500());

      renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

      expect(await screen.findByText('Muutoshistoriaa ei voitu hakea.')).toBeInTheDocument();
      const skills = within(screen.getByRole('region', { name: 'Osaamiset' }));
      expect(skills.getAllByRole('listitem')).toHaveLength(2);
      expect(screen.queryByRole('button', { name: /^Java/ })).not.toBeInTheDocument();
    });
  });

  it('asks a plain user for no history, and shows no trace of one', async () => {
    const asked = vi.fn();
    server.use(
      getGetColleagueProfileMockHandler(colleague),
      getGetRatingHistoryMockHandler(() => {
        asked();
        return [];
      })
    );

    renderWithProviders(<ColleagueProfile employeeId={colleagueId} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Liisa Laine' })).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
    expect(screen.queryByText(/historia/i)).not.toBeInTheDocument();
  });
});
