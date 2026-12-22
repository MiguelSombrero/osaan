import type { RequestHandler } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  getGetDemandMockHandler, getGetDemandMockHandler503, getGetDemandTeamsMockHandler, getGetDemandTeamsMockHandler503,
  getRemoveDemandMockHandler, getSaveDemandMockHandler, getSaveDemandMockHandler400,
} from '@/api/generated/projects/projects.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import type { DemandRequest, DemandResponse, TeamsResponse } from '@/api/generated/projects/projects.schemas';
import { ProjectDemand } from '@/components/projects/project-demand';
import { renderWithProviders, screen, userEvent, waitFor, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const java = '10000000-0000-0000-0000-000000000001';
const python = '10000000-0000-0000-0000-000000000002';

const demand: DemandResponse = {
  id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', people: 2,
  competences: [{ skillId: java, skillName: 'java', minimumRating: 4 }, { skillId: python, skillName: 'python', minimumRating: 4 }],
};
const person = (n: number, firstName: string, lastName: string, free: number, competences: Array<[string, number]>) => ({
  employeeId: `eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee${n}`, firstName, lastName, free,
  competences: competences.map(([skillName, rating]) => ({ skillId: skillName === 'java' ? java : python, skillName, rating })),
});
const found: TeamsResponse = {
  teams: [
    { people: [person(1, 'Petri', 'Leinonen', 100, [['java', 4]]), person(2, 'Sari', 'Niemi', 100, [['python', 4]])] },
    { people: [person(3, 'Emilia', 'Salonen', 0, [['java', 5], ['python', 5]])] },
  ],
  more: false, unmetCompetences: [],
};
const none = (unmet: TeamsResponse['unmetCompetences'] = []): TeamsResponse => ({ teams: [], more: false, unmetCompetences: unmet });

function setup({ saved = demand as DemandResponse | null, teams = found, memberCount = 0, instead = [] as RequestHandler[] } = {}) {
  server.use(
    getGetDemandMockHandler({ demand: saved }),
    getGetDemandTeamsMockHandler(teams),
    getGetSkillsMockHandler({ skills: [{ id: java, name: 'java' }, { id: python, name: 'python' }] }),
  );
  if (instead.length) server.use(...instead);
  renderWithProviders(<ProjectDemand projectId={id} memberCount={memberCount} />);
  return userEvent.setup();
}

async function addSkill(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(await screen.findByRole('combobox', { name: 'Lisää osaaminen' }), name);
  await user.click(await screen.findByRole('option', { name }));
}

const people = () => within(screen.getByRole('group', { name: 'Henkilöitä enintään' }));
const count = () => people().getByRole('status').textContent;
const more = () => people().getByRole('button', { name: 'Lisää henkilöitä' });

describe('ProjectDemand', () => {
  it('starts at one person, stops at the number of competences and follows a removal', async () => {
    const user = setup({ saved: null });
    await addSkill(user, 'java');
    expect(count()).toBe('1');
    expect(more()).toHaveAttribute('aria-disabled', 'true');
    await addSkill(user, 'python');
    await user.click(more());
    expect(count()).toBe('2');
    expect(more()).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Poista ehto: python' }));
    expect(count()).toBe('1');
  });

  it('saves a new demand and then lists its teams', async () => {
    let sent: DemandRequest | undefined;
    const user = setup({ saved: null });
    server.use(getSaveDemandMockHandler(async ({ request }) => {
      sent = await request.json();
      server.use(getGetDemandMockHandler({ demand: { ...demand, people: 1, competences: [demand.competences[0]] } }));
      return { ...demand, people: 1, competences: [demand.competences[0]] };
    }));
    expect(await screen.findByText('Tallenna osaamistarve, niin näet sopivat tekijät.')).toBeVisible();
    await addSkill(user, 'java');
    await user.click(screen.getByRole('button', { name: 'Tallenna tarve' }));
    expect(await screen.findByRole('heading', { name: /Tiimi 1/ })).toBeVisible();
    expect(sent).toEqual({ people: 1, competences: [{ skillId: java, minimumRating: 3 }] });
    expect(screen.getByText('Osaamistarve tallennettu.')).toBeInTheDocument();
  });

  it('announces the finding and then the count in the same status region', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    setup({ instead: [getGetDemandTeamsMockHandler(async () => { await held; return found; })] });
    const region = (await screen.findByText('Etsitään tiimejä…')).closest('[role="status"]');
    expect(region).not.toBeNull();
    answer();
    expect((await screen.findByText('2 tiimiä')).closest('[role="status"]')).toBe(region);
  });

  it('shows each team with its people, what they cover and how free they are', async () => {
    setup();
    const team = (await screen.findByRole('heading', { name: 'Tiimi 1 · 2 henkilöä' })).closest('li')!;
    const petri = within(team).getByText('Petri Leinonen').closest('li')!;
    const sari = within(team).getByText('Sari Niemi').closest('li')!;
    expect(petri).toHaveTextContent('java');
    expect(petri).not.toHaveTextContent('python');
    expect(sari).toHaveTextContent('Vapaana 100 %');
    expect(screen.getByRole('heading', { name: 'Emilia Salonen' })).toBeVisible();
    expect(screen.getByText('2 tiimiä')).toBeVisible();
    expect(screen.queryByText(/Ei mahdu/)).not.toBeInTheDocument();
  });

  it('marks a team larger than the places left as not fitting', async () => {
    setup({ memberCount: 9 });
    expect(await screen.findByText('Ei mahdu: vapaita paikkoja 1')).toBeVisible();
    expect(screen.getAllByText(/Ei mahdu/)).toHaveLength(1);
  });

  it('says when there are more teams than it shows', async () => {
    setup({ teams: { ...found, more: true } });
    expect(await screen.findByText('Näytetään 2 ensimmäistä tiimiä. Niitä on enemmän.')).toBeVisible();
  });

  it('names the competences nobody has when no team meets the demand', async () => {
    setup({ teams: none([{ skillId: java, skillName: 'java', minimumRating: 4 }]) });
    expect(await screen.findByText('Kukaan projektin ulkopuolinen ei täytä näitä: java vähintään 4.')).toBeVisible();
  });

  it('says more people are needed when every competence has someone', async () => {
    setup({ teams: none() });
    expect(await screen.findByText(/Tarvitaan useampi henkilö/)).toBeVisible();
  });

  it('keeps the saved teams and says so while there are unsaved changes, and reverts', async () => {
    const user = setup();
    await screen.findByText('2 tiimiä');
    await user.click(within(screen.getByRole('group', { name: 'Vähimmäistaso: java' })).getByRole('button', { name: /^5/ }));
    expect(screen.getByText(/Näytetään tallennetun tarpeen tulokset/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Peru' }));
    expect(screen.queryByText(/Näytetään tallennetun tarpeen tulokset/)).not.toBeInTheDocument();
  });

  it('removes the demand and brings it back on undo', async () => {
    let removed = false;
    let restored: DemandRequest | undefined;
    const user = setup();
    server.use(
      getRemoveDemandMockHandler(() => {
        removed = true;
        server.use(getGetDemandMockHandler({ demand: null }));
      }),
      getSaveDemandMockHandler(async ({ request }) => {
        restored = await request.json();
        server.use(getGetDemandMockHandler({ demand }));
        return demand;
      }),
    );
    await user.click(await screen.findByRole('button', { name: 'Poista tarve' }));
    expect(await screen.findByText('Tallenna osaamistarve, niin näet sopivat tekijät.')).toBeVisible();
    expect(removed).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Kumoa' }));
    expect(await screen.findByText('2 tiimiä')).toBeVisible();
    expect(restored).toEqual({ people: 2, competences: [{ skillId: java, minimumRating: 4 }, { skillId: python, minimumRating: 4 }] });
  });

  it.each([
    ['demand-competence-count', 'Valitse 1–5 osaamista.'],
    ['demand-skill-repeated', 'Sama osaaminen on valittu kahdesti.'],
    ['demand-rating-invalid', 'Tason täytyy olla 1–5.'],
    ['demand-people-invalid', 'Henkilöiden määrän täytyy olla vähintään 1.'],
    ['demand-too-many-people', 'Henkilöitä voi olla enintään yhtä monta kuin osaamisia.'],
    ['demand-skill-unknown', 'Valittua osaamista ei enää ole luettelossa.'],
  ])('tells why %s was refused and keeps what was chosen', async (problem, text) => {
    const user = setup({ saved: null });
    server.use(getSaveDemandMockHandler400({ type: `urn:osaan:problem:${problem}`, title: 'Bad Request', status: 400 }));
    await addSkill(user, 'java');
    await user.click(screen.getByRole('button', { name: 'Tallenna tarve' }));
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Poista ehto: java' })).toBeVisible();
  });

  it('offers a retry when the demand cannot be read', async () => {
    const user = setup({ instead: [getGetDemandMockHandler503({ title: 'Unavailable', status: 503 })] });
    await screen.findByText('Osaamistarpeen lataus epäonnistui.');
    server.use(getGetDemandMockHandler({ demand }));
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));
    expect(await screen.findByText('2 tiimiä')).toBeVisible();
  });

  it('offers a retry when the teams cannot be found', async () => {
    const user = setup({ instead: [getGetDemandTeamsMockHandler503({ title: 'Unavailable', status: 503 })] });
    expect(await screen.findByText(/Tiimien haku epäonnistui/)).toBeVisible();
    server.use(getGetDemandTeamsMockHandler(found));
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));
    await waitFor(() => expect(screen.getByText('2 tiimiä')).toBeVisible());
  });
});
