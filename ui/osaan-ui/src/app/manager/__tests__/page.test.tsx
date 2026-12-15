import { delay } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSearchEmployeesMockHandler, getSearchEmployeesMockHandler500 } from '@/api/generated/competences/competences.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import ManagerPage from '@/app/manager/page';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
    signIn: { social: vi.fn() },
    signOut: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/manager',
}));

const person = (id: string, firstName: string, lastName: string, rating: number) => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  matchedSkills: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', skillName: 'Java', rating }],
});

const found = [person('anna', 'Anna', 'Korhonen', 4), person('aleksi', 'Aleksi', 'Järvinen', 5)];

async function search(user: ReturnType<typeof userEvent.setup>, level = 4) {
  await user.type(screen.getByRole('combobox', { name: 'Lisää osaaminen' }), 'jav');
  await user.click(await screen.findByRole('option', { name: 'Java' }));
  await user.click(screen.getByRole('button', { name: new RegExp(`^${level} — `) }));
  await user.click(screen.getByRole('button', { name: 'Hae työntekijöitä' }));
}

describe('ManagerPage', () => {
  const requested = vi.fn();

  beforeEach(() => {
    requested.mockReset();
    server.use(
      getGetSkillsMockHandler({ skills: [{ id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java' }] }),
      getSearchEmployeesMockHandler(({ request }) => {
        requested(Object.fromEntries(new URL(request.url).searchParams));
        return found;
      })
    );
  });

  it('asks for a condition before anything is searched', () => {
    renderWithProviders(<ManagerPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Etsi osaamisella' })).toBeInTheDocument();
    expect(screen.getByText('Lisää hakuehto ja hae')).toBeInTheDocument();
    expect(screen.getByText('Tiimi on tyhjä. Lisää osaajia tuloksista.')).toBeInTheDocument();
    expect(screen.getAllByRole('status').map((s) => s.textContent)).toEqual(['', '']);
  });

  it('searches the chosen skill and level, and lists the best first with the count announced', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);

    await search(user);

    expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
    expect(requested).toHaveBeenCalledWith({ skillName: 'Java', minRating: '4' });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Aleksi Järvinen',
      'Anna Korhonen',
    ]);
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('2 osaajaa löytyi, parhaat ensin');
  });

  it('folds the conditions into a line on a phone once there are results, and opens them again', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);
    const fold = screen.getByRole('button', { name: /Hakuehdot.*Muokkaa/ });
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    expect(fold).toHaveTextContent('Ei hakuehtoja');

    await search(user);
    await screen.findByText('2 osaajaa löytyi, parhaat ensin');

    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(fold).toHaveTextContent('Java · Edistynyt tai parempi');
    await user.click(fold);
    expect(fold).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps a team of people from the results, one entry per person', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);
    await search(user);

    await user.click(await screen.findByRole('button', { name: 'Lisää tiimiin: Anna Korhonen' }));
    await user.click(screen.getByRole('button', { name: 'Lisää tiimiin: Aleksi Järvinen' }));
    const tray = screen.getByRole('region', { name: 'Tiimini' });
    await user.click(within(tray).getByRole('button', { name: 'Poista tiimistä: Anna Korhonen' }));

    expect(screen.getByRole('button', { name: 'Lisää tiimiin: Anna Korhonen' })).toBeInTheDocument();
    expect(within(tray).getByRole('status')).toHaveTextContent('1');
    await user.click(within(tray).getByRole('button', { name: /Näytä tiimi/ }));
    expect(within(tray).getAllByRole('article').map((a) => within(a).getByRole('heading').textContent)).toEqual([
      'Aleksi Järvinen',
    ]);
  });

  it('says so when nobody has the skill at that level', async () => {
    const user = userEvent.setup();
    server.use(getSearchEmployeesMockHandler([]));
    renderWithProviders(<ManagerPage />);

    await search(user);

    expect(await screen.findByText('Työntekijöitä ei löytynyt')).toBeInTheDocument();
    expect(screen.getByText('Ei työntekijöitä osaamisella Java ja vähimmäistasolla 4')).toBeInTheDocument();
    expect(screen.queryByText('Lisää hakuehto ja hae')).not.toBeInTheDocument();
  });

  it('says the search failed, and tries again on request', async () => {
    const user = userEvent.setup();
    server.use(getSearchEmployeesMockHandler500());
    renderWithProviders(<ManagerPage />);
    await search(user);
    expect(await screen.findByText('Osaamisten lataus epäonnistui', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('Lisää hakuehto ja hae')).not.toBeInTheDocument();

    server.use(getSearchEmployeesMockHandler(found));
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));

    expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
  });

  it('takes a person off the team again from the result row', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);
    await search(user);

    await user.click(await screen.findByRole('button', { name: 'Lisää tiimiin: Anna Korhonen' }));
    await user.click(screen.getByRole('button', { name: 'Lisää tiimiin: Aleksi Järvinen' }));
    const row = screen.getByRole('heading', { name: 'Anna Korhonen' }).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Poista tiimistä: Anna Korhonen' }));

    const tray = screen.getByRole('region', { name: 'Tiimini' });
    expect(within(tray).getByRole('status')).toHaveTextContent('1');
    expect(screen.getAllByRole('button', { name: 'Poista tiimistä: Aleksi Järvinen' })).toHaveLength(2);
  });

  it('counts one person in the singular, and says level 5 alone in the summary', async () => {
    const user = userEvent.setup();
    server.use(getSearchEmployeesMockHandler([found[1]]));
    renderWithProviders(<ManagerPage />);

    await search(user, 5);

    expect(await screen.findByText('1 osaaja löytyi, parhaat ensin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hakuehdot.*Muokkaa/ })).toHaveTextContent(/Java · Asiantuntija(?! tai)/);
  });

  it('shows that it is searching, in place of the empty state', async () => {
    const user = userEvent.setup();
    server.use(
      getSearchEmployeesMockHandler(async () => {
        await delay(200);
        return found;
      })
    );
    renderWithProviders(<ManagerPage />);

    await search(user);

    expect(await screen.findByText('Ladataan…')).toBeInTheDocument();
    expect(screen.queryByText('Lisää hakuehto ja hae')).not.toBeInTheDocument();
    expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
    expect(screen.queryByText('Ladataan…')).not.toBeInTheDocument();
  });
});
