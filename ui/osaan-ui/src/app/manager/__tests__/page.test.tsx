import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSearchEmployeesMockHandler, getSearchEmployeesMockHandler500 } from '@/api/generated/competences/competences.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import {
  getCreateSubscriptionMockHandler,
  getCreateSubscriptionMockHandler500,
  getDeleteSubscriptionMockHandler,
  getDeleteSubscriptionMockHandler500,
  getGetSubscriptionsMockHandler,
  getGetSubscriptionsMockHandler500,
} from '@/api/generated/subscriptions/subscriptions.msw';
import type { SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';
import ManagerPage from '@/app/manager/page';
import { renderWithProviders, screen, userEvent, waitFor, waitForElementToBeRemoved, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
    signIn: { social: vi.fn() },
    signOut: vi.fn(),
  },
}));

const url = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/manager',
  useSearchParams: () => new URLSearchParams(url.query),
}));

const JAVA = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
const CUCUMBER = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd5';
const RUST = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd6';
const skillNames: Record<string, string> = { [JAVA]: 'Java', [CUCUMBER]: 'Cucumber', [RUST]: 'Rust' };
const subscriptionOf = (id: string, conditions: { skillId: string; minRating: number }[]): SubscriptionDto => ({
  id,
  conditions: conditions.map((c) => ({ ...c, skillName: skillNames[c.skillId] })),
  email: 'mikko@example.com',
  createdAt: '2026-12-01T10:00:00Z',
});
const subscription = (id: string, skillId: string, _skillName: string, rating: number): SubscriptionDto =>
  subscriptionOf(id, [{ skillId, minRating: rating }]);
const javaFour = subscription('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', JAVA, 'Java', 4);
const cucumberFour = subscription('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', CUCUMBER, 'Cucumber', 4);
const rustThree = subscription('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd6', 'Rust', 3);
const javaFive = subscription('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', JAVA, 'Java', 5);

const person = (id: string, firstName: string, lastName: string, rating: number) => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  skills: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', skillName: 'Java', rating }],
});

// The service answers best first
const found = [person('aleksi', 'Aleksi', 'Järvinen', 5), person('anna', 'Anna', 'Korhonen', 4)];

async function choose(user: ReturnType<typeof userEvent.setup>, typed: string, option: string, level: number) {
  await user.type(screen.getByRole('combobox', { name: 'Lisää osaaminen' }), typed);
  await user.click(await screen.findByRole('option', { name: option }));
  const levels = screen.getByRole('group', { name: `Vähimmäistaso: ${option}` });
  await user.click(within(levels).getByRole('button', { name: new RegExp(`^${level} — `) }));
}

async function search(user: ReturnType<typeof userEvent.setup>, level = 4) {
  await user.type(screen.getByRole('combobox', { name: 'Lisää osaaminen' }), 'jav');
  await user.click(await screen.findByRole('option', { name: 'Java' }));
  await user.click(screen.getByRole('button', { name: new RegExp(`^${level} — `) }));
  await user.click(screen.getByRole('button', { name: 'Hae työntekijöitä' }));
}

describe('ManagerPage', () => {
  const requested = vi.fn();
  const created = vi.fn();
  const deleted = vi.fn();
  let stored: SubscriptionDto[];

  beforeEach(() => {
    requested.mockReset();
    created.mockReset();
    deleted.mockReset();
    stored = [];
    url.query = '';
    server.use(
      getGetSkillsMockHandler({
        skills: [
          { id: JAVA, name: 'Java' },
          { id: CUCUMBER, name: 'Cucumber' },
          { id: RUST, name: 'Rust' },
        ],
      }),
      // Nobody has Cucumber
      getSearchEmployeesMockHandler(({ request }) => {
        const conditions = new URL(request.url).searchParams.getAll('condition');
        requested(conditions);
        return conditions.some((c) => c.startsWith(JAVA)) ? found : [];
      }),
      getGetSubscriptionsMockHandler(() => stored),
      getCreateSubscriptionMockHandler(async ({ request }) => {
        const draft = (await request.json()) as { conditions: { skillId: string; minRating: number }[] };
        created(draft);
        const added = subscriptionOf('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9', draft.conditions);
        stored = [...stored, added];
        return added;
      }),
      getDeleteSubscriptionMockHandler(({ params }) => {
        deleted(params.id);
        stored = stored.filter((s) => s.id !== params.id);
      })
    );
  });

  it('asks for a condition before anything is searched', async () => {
    renderWithProviders(<ManagerPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Etsi osaamisella' })).toBeInTheDocument();
    expect(screen.getByText('Lisää hakuehto ja hae')).toBeInTheDocument();
    expect(screen.getByText('Tiimi on tyhjä. Lisää osaajia tuloksista.')).toBeInTheDocument();
    expect(await screen.findByText('Ei tilauksia.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tilaa haku' })).toBeDisabled();
  });

  it('searches the chosen skill and level, and lists the people as the service ranked them with the count announced', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);

    await search(user);

    expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
    expect(requested).toHaveBeenCalledWith([`${JAVA}:4`]);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.replace(' (avautuu uuteen välilehteen)', ''))).toEqual([
      'Aleksi Järvinen',
      'Anna Korhonen',
    ]);
    expect(screen.getByText('2 osaajaa löytyi, parhaat ensin')).toHaveAttribute('role', 'status');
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
    expect(screen.getByText('Ei työntekijöitä, jotka täyttävät kaikki hakuehdot: Java 4+')).toBeInTheDocument();
    expect(screen.queryByText('Lisää hakuehto ja hae')).not.toBeInTheDocument();
  });

  it('searches by several conditions at once and says what none could meet', async () => {
    const user = userEvent.setup();
    server.use(getSearchEmployeesMockHandler([]));
    renderWithProviders(<ManagerPage />);

    await choose(user, 'jav', 'Java', 4);
    await choose(user, 'rus', 'Rust', 3);
    await user.click(screen.getByRole('button', { name: 'Hae työntekijöitä' }));

    expect(await screen.findByText('Ei työntekijöitä, jotka täyttävät kaikki hakuehdot: Java 4+, Rust 3+')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hakuehdot.*Muokkaa/ })).toHaveTextContent(/Java · Edistynyt tai parempi, Rust · Osaava tai parempi/);
  });

  it('sends every condition to the service', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManagerPage />);

    await choose(user, 'jav', 'Java', 4);
    await choose(user, 'rus', 'Rust', 3);
    await user.click(screen.getByRole('button', { name: 'Hae työntekijöitä' }));

    await screen.findByText('2 osaajaa löytyi, parhaat ensin');
    expect(requested).toHaveBeenCalledWith([`${JAVA}:4`, `${RUST}:3`]);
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
    const row = screen.getByRole('heading', { name: /^Anna Korhonen/ }).closest('li')!;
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

  describe('subscriptions', () => {
    const pick = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name}`) });
    const subscribe = () => screen.getByRole('button', { name: /^Tilaa haku$|^Tilattu$/ });

    it('subscribes to the conditions in the box when they find nobody, and says what will be mailed', async () => {
      const user = userEvent.setup();
      renderWithProviders(<ManagerPage />);
      await screen.findByText('Ei tilauksia.');
      await choose(user, 'cuc', 'Cucumber', 4);

      await user.click(subscribe());

      expect(await screen.findByText('Tilaus lisätty: Cucumber 4+. Ilmoitus tulee uusista osumista.')).toBeInTheDocument();
      expect(created).toHaveBeenCalledWith({ conditions: [{ skillId: CUCUMBER, minRating: 4 }] });
      expect(screen.getByText('Lisää hakuehto ja hae')).toBeInTheDocument();
      expect(subscribe()).toHaveTextContent('Tilattu');
      expect(subscribe()).toHaveFocus();
      const row = await pick('Cucumber');
      expect(row).toHaveTextContent('0 osumaa');
      expect(screen.queryByText('Ei tilauksia.')).not.toBeInTheDocument();
    });

    it('subscribes to a search by several skills, names them all, and lists the subscription with each', async () => {
      const user = userEvent.setup();
      renderWithProviders(<ManagerPage />);
      await screen.findByText('Ei tilauksia.');
      await choose(user, 'jav', 'Java', 4);
      await choose(user, 'rus', 'Rust', 3);

      await user.click(subscribe());

      expect(await screen.findByText('Tilaus lisätty: Java 4+, Rust 3+. Ilmoitus tulee uusista osumista.')).toBeInTheDocument();
      expect(created).toHaveBeenCalledWith({
        conditions: [
          { skillId: JAVA, minRating: 4 },
          { skillId: RUST, minRating: 3 },
        ],
      });
      expect(subscribe()).toHaveTextContent('Tilattu');
      const row = await pick('Java');
      expect(row).toHaveTextContent(/^Java.*Edistynyt tai parempi.*Rust.*Osaava tai parempi/);
    });

    it('announces the new subscription in a status that was on the page before its text', async () => {
      const user = userEvent.setup();
      renderWithProviders(<ManagerPage />);
      await screen.findByText('Ei tilauksia.');
      const notice = screen
        .getAllByRole('status')
        .find((status) => status.textContent === '')!;
      await choose(user, 'cuc', 'Cucumber', 4);

      await user.click(subscribe());

      expect(await within(notice).findByText(/^Tilaus lisätty: Cucumber 4\+/)).toBeInTheDocument();
    });

    it('does not subscribe twice to the same search, and subscribes again once a condition differs', async () => {
      const user = userEvent.setup();
      stored = [cucumberFour, javaFour];
      renderWithProviders(<ManagerPage />);
      await pick('Java');
      await choose(user, 'jav', 'Java', 4);

      expect(subscribe()).toHaveTextContent('Tilattu');
      expect(subscribe()).toHaveAttribute('aria-disabled', 'true');
      await user.click(subscribe());
      expect(created).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: /^3 — / }));
      expect(subscribe()).toHaveTextContent('Tilaa haku');
      expect(subscribe()).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('calls the same skills in another order the same subscription, and one more skill another', async () => {
      const user = userEvent.setup();
      stored = [subscriptionOf('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10', [
        { skillId: JAVA, minRating: 4 },
        { skillId: RUST, minRating: 3 },
      ])];
      renderWithProviders(<ManagerPage />);
      await pick('Java');

      await choose(user, 'rus', 'Rust', 3);
      await choose(user, 'jav', 'Java', 4);
      expect(subscribe()).toHaveTextContent('Tilattu');

      await choose(user, 'cuc', 'Cucumber', 4);
      expect(subscribe()).toHaveTextContent('Tilaa haku');
    });

    it('loads a subscription of several conditions into the box and searches all of them', async () => {
      const user = userEvent.setup();
      stored = [subscriptionOf('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10', [
        { skillId: JAVA, minRating: 4 },
        { skillId: RUST, minRating: 3 },
      ])];
      renderWithProviders(<ManagerPage />);

      await user.click(await pick('Java'));

      await screen.findByText('Tilattu haku');
      expect(requested).toHaveBeenLastCalledWith([`${JAVA}:4`, `${RUST}:3`]);
      const conditions = screen.getByRole('list', { name: 'Hakuehdot' });
      expect(within(conditions).getAllByRole('listitem')).toHaveLength(2);
    });

    it('subscribes to a skill at the level another skill is subscribed at', async () => {
      const user = userEvent.setup();
      stored = [cucumberFour];
      renderWithProviders(<ManagerPage />);
      await pick('Cucumber');

      await choose(user, 'jav', 'Java', 4);

      expect(subscribe()).toHaveTextContent('Tilaa haku');
    });

    it('takes the notice away by itself after a while', async () => {
      const user = userEvent.setup();
      stored = [javaFour];
      renderWithProviders(<ManagerPage />);
      await pick('Java');
      await user.click(screen.getByRole('button', { name: 'Poista tilaus: Java 4+' }));
      const notice = await screen.findByText('Tilaus poistettu: Java 4+.');

      await waitForElementToBeRemoved(notice, { timeout: 5000 });
    }, 10_000);

    it('says when the subscription could not be added, and leaves the search unsubscribed', async () => {
      const user = userEvent.setup();
      server.use(getCreateSubscriptionMockHandler500());
      renderWithProviders(<ManagerPage />);
      await choose(user, 'cuc', 'Cucumber', 4);

      await user.click(subscribe());

      expect(await screen.findByText('Tilausta ei voitu lisätä. Yritä uudelleen.')).toBeInTheDocument();
      expect(subscribe()).toHaveTextContent('Tilaa haku');
    });

    it('lists the subscriptions with matches first, each with how many people match it now', async () => {
      stored = [cucumberFour, rustThree, javaFour];
      renderWithProviders(<ManagerPage />);

      const list = await screen.findByRole('list', { name: 'Tilauksesi' });
      expect(await within(list).findByText('2 osumaa')).toBeInTheDocument();
      await waitFor(() => expect(within(list).getAllByText('0 osumaa')).toHaveLength(2));
      expect(screen.getByRole('button', { name: /^Tilauksesi.*3 tilausta/ })).toBeInTheDocument();
      expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringMatching(/^Java.*Edistynyt tai parempi.*2 osumaa/),
        expect.stringMatching(/^Cucumber.*0 osumaa/),
        expect.stringMatching(/^Rust.*0 osumaa/),
      ]);
    });

    it('leaves out a subscription the service sent without its skill name', async () => {
      stored = [{ id: cucumberFour.id, conditions: [{ skillId: CUCUMBER, minRating: 4 }] }, javaFour];
      renderWithProviders(<ManagerPage />);

      await pick('Java');

      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });

    it('loads a subscription into the box and searches, so its matches are the results', async () => {
      const user = userEvent.setup();
      stored = [javaFour, cucumberFour];
      renderWithProviders(<ManagerPage />);

      await user.click(await pick('Java'));

      expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
      const conditions = screen.getByRole('list', { name: 'Hakuehdot' });
      expect(within(conditions).getByText('Java')).toBeInTheDocument();
      expect(within(conditions).getByRole('button', { name: /^4 — / })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('Tilattu haku')).toBeInTheDocument();
      expect(subscribe()).toHaveTextContent('Tilattu');
      expect(screen.getByRole('button', { name: /^Java/ })).toHaveAttribute('aria-current', 'true');
      await user.click(screen.getByRole('button', { name: 'Lisää tiimiin: Anna Korhonen' }));
      expect(within(screen.getByRole('region', { name: 'Tiimini' })).getByRole('status')).toHaveTextContent('1');
    });

    it('calls a search that is not a subscription a search, and the changed one too', async () => {
      const user = userEvent.setup();
      stored = [javaFour];
      renderWithProviders(<ManagerPage />);

      await user.click(await pick('Java'));
      await screen.findByText('Tilattu haku');
      await user.click(screen.getByRole('button', { name: /^3 — / }));
      await user.click(screen.getByRole('button', { name: 'Hae työntekijöitä' }));

      await screen.findByText('2 osaajaa löytyi, parhaat ensin');
      expect(screen.queryByText('Tilattu haku')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Java/ })).not.toHaveAttribute('aria-current');
    });

    it('removes a subscription, says so, and puts the focus on the next one', async () => {
      const user = userEvent.setup();
      stored = [javaFour, cucumberFour];
      renderWithProviders(<ManagerPage />);
      await pick('Java');

      await user.click(screen.getByRole('button', { name: 'Poista tilaus: Java 4+' }));

      expect(await screen.findByText('Tilaus poistettu: Java 4+.')).toBeInTheDocument();
      expect(deleted).toHaveBeenCalledWith(javaFour.id);
      expect(screen.queryByRole('button', { name: /^Java/ })).not.toBeInTheDocument();
      expect(await pick('Cucumber')).toHaveFocus();
    });

    it('puts the focus on the one before when the last subscription is removed', async () => {
      const user = userEvent.setup();
      stored = [javaFour, cucumberFour];
      renderWithProviders(<ManagerPage />);
      await screen.findByText('2 osumaa');
      await pick('Cucumber');

      await user.click(screen.getByRole('button', { name: 'Poista tilaus: Cucumber 4+' }));

      await screen.findByText('Tilaus poistettu: Cucumber 4+.');
      expect(await pick('Java')).toHaveFocus();
    });

    it('names level 5 alone, with no plus and no "or higher"', async () => {
      stored = [javaFive];
      renderWithProviders(<ManagerPage />);

      const row = await pick('Java');

      expect(row).toHaveTextContent('Asiantuntija');
      expect(row).not.toHaveTextContent('tai parempi');
      expect(screen.getByRole('button', { name: 'Poista tilaus: Java 5' })).toBeInTheDocument();
    });

    it('says one match in the singular, nothing while counting, and when a count could not be read', async () => {
      stored = [javaFour, cucumberFour];
      server.use(
        http.get('*/api/employees/search', async ({ request }) => {
          if (new URL(request.url).searchParams.get('condition')?.startsWith(CUCUMBER)) {
            return HttpResponse.json({ title: 'Internal Server Error', status: 500 }, { status: 500, headers: { 'Content-Type': 'application/problem+json' } });
          }
          await delay(100);
          return HttpResponse.json([found[0]]);
        })
      );
      renderWithProviders(<ManagerPage />);

      const java = await pick('Java');
      expect(java).not.toHaveTextContent(/osuma/);
      expect(await screen.findByText('1 osuma')).toBeInTheDocument();
      expect(await screen.findByText('osumia ei saatu', {}, { timeout: 5000 })).toBeInTheDocument();
    });

    it('says the list is empty once the last subscription is removed, with the focus kept on the page', async () => {
      const user = userEvent.setup();
      stored = [javaFour];
      renderWithProviders(<ManagerPage />);
      await pick('Java');

      await user.click(screen.getByRole('button', { name: 'Poista tilaus: Java 4+' }));

      expect(await screen.findByText('Ei tilauksia.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Tilauksesi' })).toHaveFocus();
      expect(screen.getByRole('heading', { name: 'Tilauksesi' })).toHaveAttribute('tabindex', '-1');
      expect(screen.queryByRole('list', { name: 'Tilauksesi' })).not.toBeInTheDocument();
    });

    it('says when a subscription could not be removed, and keeps it', async () => {
      const user = userEvent.setup();
      stored = [javaFour];
      server.use(getDeleteSubscriptionMockHandler500());
      renderWithProviders(<ManagerPage />);
      await pick('Java');

      await user.click(screen.getByRole('button', { name: 'Poista tilaus: Java 4+' }));

      expect(await screen.findByText('Tilausta ei voitu poistaa. Yritä uudelleen.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Java/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Poista tilaus: Java 4+' })).toHaveFocus();
    });

    it('says the subscriptions could not be loaded, and loads them again on request', async () => {
      const user = userEvent.setup();
      server.use(getGetSubscriptionsMockHandler500());
      renderWithProviders(<ManagerPage />);
      expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Tilausten lataus epäonnistui');
      expect(screen.getByRole('button', { name: /^Tilauksesi.*Tilausten lataus epäonnistui/ })).toBeInTheDocument();
      expect(screen.queryByText('Ei tilauksia.')).not.toBeInTheDocument();

      stored = [javaFour];
      server.use(getGetSubscriptionsMockHandler(() => stored));
      await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));

      expect(await pick('Java')).toBeInTheDocument();
    });

    it('says the subscriptions are loading', async () => {
      server.use(
        getGetSubscriptionsMockHandler(async () => {
          await delay(200);
          return [javaFour];
        })
      );
      renderWithProviders(<ManagerPage />);

      expect(await screen.findByText('Ladataan tilauksia…')).toBeInTheDocument();
      expect(screen.queryByText('Ei tilauksia.')).not.toBeInTheDocument();
      expect(await pick('Java')).toBeInTheDocument();
      expect(screen.queryByText('Ladataan tilauksia…')).not.toBeInTheDocument();
    });

    it('opens and closes the section on a phone, and folds it once one is picked', async () => {
      const user = userEvent.setup();
      stored = [javaFour];
      renderWithProviders(<ManagerPage />);
      const toggle = await screen.findByRole('button', { name: /^Tilauksesi.*1 tilaus(?!ta)/ });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(toggle).toHaveTextContent('Näytä');

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(toggle).toHaveTextContent('Piilota');
      await user.click(await pick('Java'));

      expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens Find talent with the subscription of ?subscription= loaded and searched', async () => {
      const user = userEvent.setup();
      stored = [cucumberFour, javaFour];
      url.query = `subscription=${javaFour.id}`;
      renderWithProviders(<ManagerPage />);

      expect(await screen.findByText('2 osaajaa löytyi, parhaat ensin')).toBeInTheDocument();
      expect(within(screen.getByRole('list', { name: 'Hakuehdot' })).getByText('Java')).toBeInTheDocument();
      expect(screen.getByText('Tilattu haku')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^3 — / }));
      expect(screen.getByRole('button', { name: /^3 — / })).toHaveAttribute('aria-pressed', 'true');
    });

    it('opens as if it had no parameter when ?subscription= is not one of the manager\'s own', async () => {
      stored = [javaFour];
      url.query = 'subscription=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaff';
      renderWithProviders(<ManagerPage />);

      await pick('Java');
      expect(screen.getByText('Lisää hakuehto ja hae')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Hakuehdot' })).not.toBeInTheDocument();
    });
  });
});
