import type { RequestHandler } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  getGetDemandMockHandler, getGetDemandMockHandler503, getGetDemandTeamsMockHandler, getGetDemandTeamsMockHandler503, getGetDemandTeamsMockHandler404, getSaveDemandMockHandler503,
  getRemoveDemandMockHandler, getSaveDemandMockHandler, getSaveDemandMockHandler400,
  getAddTeamMockHandler, getAddTeamMockHandler409, getNarrowDemandMockHandler, getNarrowDemandMockHandler409,
} from '@/api/generated/projects/projects.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import type { DemandRequest, DemandResponse, TeamRequest, TeamsResponse } from '@/api/generated/projects/projects.schemas';
import { ProjectDemand } from '@/components/projects/project-demand';
import { renderWithProviders, screen, userEvent, waitFor, waitForElementToBeRemoved, within } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

// jsdom does not implement modal dialogs.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};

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
    getGetSkillsMockHandler({ page: 0, size: 12, totalElements: 2, totalPages: 1, first: true, last: true, skills: [{ id: java, name: 'java', approved: true, source: 'ADMIN' as const }, { id: python, name: 'python', approved: true, source: 'ADMIN' as const }] }),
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

async function openTeam(user: ReturnType<typeof userEvent.setup>) {
  const team = (await screen.findByRole('heading', { name: 'Tiimi 1 · 2 henkilöä' })).closest('li')!;
  await user.click(within(team).getByRole('button', { name: 'Ota tiimi projektiin' }));
  return screen.getByRole('dialog');
}

const allocationOf = (name: string) => screen.getByRole('combobox', { name: `Allokaatio, ${name}` });
const submit = () => screen.getByRole('button', { name: 'Lisää 2 henkilöä projektiin' });

async function fillTeam(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(allocationOf('Petri Leinonen'), '60');
  await user.selectOptions(allocationOf('Sari Niemi'), '0');
}

async function takePetri(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Ota projektiin, Petri Leinonen' }));
  await user.selectOptions(allocationOf('Petri Leinonen'), '50');
  await user.click(screen.getByRole('button', { name: 'Lisää projektiin' }));
  return within(await screen.findByRole('dialog', { name: 'Rajataanko osaamistarve?' }));
}

const added = getAddTeamMockHandler([{ employeeId: found.teams[0].people[0].employeeId, allocation: 50 }]);
const demandCard = () => within(screen.getByRole('region', { name: 'Osaamistarve' }));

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

  it('keeps a skill added during a save as unsaved', async () => {
    const gate = Promise.withResolvers<void>();
    const saved = { ...demand, people: 1, competences: [demand.competences[0]] };
    const user = setup({ saved: null });
    server.use(getSaveDemandMockHandler(async () => {
      await gate.promise;
      server.use(getGetDemandMockHandler({ demand: saved }));
      return saved;
    }));
    await addSkill(user, 'java');
    const save = screen.getByRole('button', { name: 'Tallenna tarve' });
    await user.click(save);
    await addSkill(user, 'python');
    gate.resolve();
    await screen.findByText('2 tiimiä');
    expect(screen.getByRole('button', { name: 'Poista ehto: python' })).toBeVisible();
    expect(screen.getByText(/Näytetään tallennetun tarpeen tulokset/)).toBeVisible();
    expect(screen.queryByText('Osaamistarve tallennettu.')).toBeNull();
  });

  it('closes the staffing dialog during the team reload', async () => {
    const gate = Promise.withResolvers<void>();
    const user = setup({ instead: [added] });
    await screen.findByText('2 tiimiä');
    let searching = false;
    server.use(getGetDemandTeamsMockHandler(async () => {
      searching = true;
      await gate.promise;
      return found;
    }));
    try {
      await takePetri(user);
      expect(searching).toBe(true);
    } finally {
      gate.resolve();
    }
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
    // The team that fits is the only one that can be taken in
    expect(screen.queryByRole('button', { name: 'Ota tiimi projektiin' })).not.toBeInTheDocument();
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

  it('saves only what changed, whatever the order the skills were chosen in', async () => {
    let saves = 0;
    const user = setup();
    server.use(getSaveDemandMockHandler(() => { saves += 1; return demand; }));
    const save = await screen.findByRole('button', { name: 'Tallenna muutokset' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Poista ehto: java' }));
    await addSkill(user, 'java');
    await user.click(within(screen.getByRole('group', { name: 'Vähimmäistaso: java' })).getByRole('button', { name: /^4/ }));
    // Removing a skill lowered the number of people, which is a change until it is put back
    expect(save).not.toHaveAttribute('aria-disabled');
    await user.click(more());
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.click(save);
    expect(saves).toBe(0);
  });

  it('keeps the number of people within its bounds when the stopped buttons are pressed', async () => {
    const user = setup({ saved: null });
    expect(await screen.findByRole('button', { name: 'Tallenna tarve' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(/Mitä osaamista projektiin tarvitaan/)).toBeVisible();
    await addSkill(user, 'java');
    expect(screen.queryByText(/Mitä osaamista projektiin tarvitaan/)).not.toBeInTheDocument();
    await user.click(more());
    expect(count()).toBe('1');
    await user.click(people().getByRole('button', { name: 'Vähennä henkilöitä' }));
    expect(count()).toBe('1');
    await addSkill(user, 'python');
    await user.click(more());
    await user.click(people().getByRole('button', { name: 'Vähennä henkilöitä' }));
    expect(count()).toBe('1');
  });

  it('sends one save however often the button is pressed while it is under way', async () => {
    let saves = 0;
    const user = setup({ saved: null });
    server.use(getSaveDemandMockHandler(async () => {
      saves += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
      return demand;
    }));
    await addSkill(user, 'java');
    const save = screen.getByRole('button', { name: 'Tallenna tarve' });
    await user.click(save);
    await user.click(save);
    expect(await screen.findByText('Osaamistarve tallennettu.')).toBeInTheDocument();
    expect(saves).toBe(1);
  });

  it('says the service is not responding when a save fails without a reason of its own', async () => {
    const user = setup({ saved: null });
    server.use(getSaveDemandMockHandler503({ title: 'Unavailable', status: 503 }));
    await addSkill(user, 'java');
    await user.click(screen.getByRole('button', { name: 'Tallenna tarve' }));
    await waitFor(() => expect(screen.getAllByRole('alert').map((alert) => alert.textContent).join('')).not.toBe(''));
    expect(screen.queryByText(/Valitse 1–5 osaamista/)).not.toBeInTheDocument();
  });

  it('reads the demand again when its teams are no longer found', async () => {
    let reads = 0;
    setup({ instead: [
      getGetDemandMockHandler(() => ({ demand: (reads += 1) === 1 ? demand : null })),
      getGetDemandTeamsMockHandler404({ title: 'Not Found', status: 404 }),
    ] });
    expect(await screen.findByText('Tallenna osaamistarve, niin näet sopivat tekijät.')).toBeVisible();
    expect(reads).toBe(2);
  });

  it('takes the saved notice away after a while', async () => {
    const user = setup({ saved: null });
    await addSkill(user, 'java');
    await user.click(screen.getByRole('button', { name: 'Tallenna tarve' }));
    const notice = await screen.findByText('Osaamistarve tallennettu.');
    expect(notice.closest('[role="status"]')).not.toBeNull();
    await waitForElementToBeRemoved(notice, { timeout: 4000 });
  });

  it('removes the demand and offers no way back', async () => {
    let removed = false;
    const user = setup();
    server.use(getRemoveDemandMockHandler(() => {
      removed = true;
      server.use(getGetDemandMockHandler({ demand: null }));
    }));
    await user.click(await screen.findByRole('button', { name: 'Poista tarve' }));
    expect(await screen.findByText('Tallenna osaamistarve, niin näet sopivat tekijät.')).toBeVisible();
    expect(removed).toBe(true);
    expect(screen.queryByRole('button', { name: 'Kumoa' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Osaamistarve' })).toHaveFocus();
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

  it('offers no allocation and sends nothing while one is missing', async () => {
    let sent = 0;
    const user = setup();
    server.use(getAddTeamMockHandler(() => { sent += 1; return []; }));
    await openTeam(user);
    expect(allocationOf('Petri Leinonen')).toHaveValue('');
    expect(allocationOf('Petri Leinonen')).toHaveFocus();
    await user.selectOptions(allocationOf('Petri Leinonen'), '60');
    await user.click(submit());
    expect(screen.getByText('Anna allokaatio jokaiselle. Mitään ei lähetetty.')).toBeVisible();
    expect(allocationOf('Sari Niemi')).toHaveFocus();
    expect(allocationOf('Sari Niemi')).toHaveAccessibleDescription('Valitse allokaatio.');
    expect(sent).toBe(0);
  });

  it('keeps what was entered and names each person the service refused', async () => {
    const user = setup();
    server.use(getAddTeamMockHandler409({
      type: 'urn:osaan:problem:team-refused', title: 'Conflict', status: 409,
      refusals: [
        { employeeId: found.teams[0].people[0].employeeId, problem: 'urn:osaan:problem:allocation-capacity-exceeded', free: 20 },
        { employeeId: found.teams[0].people[1].employeeId, problem: 'urn:osaan:problem:employee-already-in-project', free: 100 },
      ],
    }));
    await openTeam(user);
    await fillTeam(user);
    await user.click(submit());
    const alert = await screen.findByText('Tiimiä ei lisätty. Ketään ei lisätty projektiin.');
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Petri Leinonen: Vapaana on enää 20 %, valitsit 60 %.');
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Sari Niemi: Henkilö on jo projektin jäsen.');
    expect(allocationOf('Petri Leinonen')).toHaveValue('60');
    expect(allocationOf('Sari Niemi')).toHaveValue('0');
    expect(within(screen.getByRole('dialog')).getByText('Vapaana 20 %')).toBeVisible();
    const petri = within(allocationOf('Petri Leinonen'));
    expect(petri.getByRole('option', { name: /^20\s%$/ })).toBeEnabled();
    expect(petri.getByRole('option', { name: /^30\s%$/ })).toBeDisabled();
    await user.selectOptions(allocationOf('Petri Leinonen'), '20');
    expect(alert.closest('[role="alert"]')).not.toHaveTextContent('Petri Leinonen');
    expect(alert.closest('[role="alert"]')).toHaveTextContent('Sari Niemi');
  });

  it('says why the whole team was refused and keeps what was entered', async () => {
    const user = setup();
    server.use(getAddTeamMockHandler409({ type: 'urn:osaan:problem:project-full', title: 'Conflict', status: 409 }));
    await openTeam(user);
    await fillTeam(user);
    await user.click(submit());
    expect(await within(screen.getByRole('dialog')).findByText('Projekti on täynnä. Poista jäsen ennen kuin lisäät uuden.')).toBeVisible();
    expect(allocationOf('Petri Leinonen')).toHaveValue('60');
  });

  it('sends everyone with their allocation and keeps the demand when declined', async () => {
    let sent: TeamRequest | undefined;
    let removals = 0;
    const user = setup();
    server.use(
      getAddTeamMockHandler(async ({ request }) => { sent = await request.json(); return []; }),
      getRemoveDemandMockHandler(() => { removals += 1; }),
    );
    await openTeam(user);
    await fillTeam(user);
    await user.click(submit());
    await user.click(await screen.findByRole('button', { name: 'Säilytä tarve' }));
    expect(sent).toEqual({ members: [
      { employeeId: found.teams[0].people[0].employeeId, allocation: 60 },
      { employeeId: found.teams[0].people[1].employeeId, allocation: 0 },
    ] });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poista tarve' })).toBeVisible();
    expect(screen.getByText('2 henkilöä lisätty projektiin.')).toBeVisible();
    expect(removals).toBe(0);
  });

  it('removes the demand only when the owner accepts it', async () => {
    let removals = 0;
    const user = setup();
    server.use(
      getAddTeamMockHandler([]),
      getRemoveDemandMockHandler(() => {
        removals += 1;
        server.use(getGetDemandMockHandler({ demand: null }));
      }),
    );
    await openTeam(user);
    await fillTeam(user);
    await user.click(submit());
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('heading', { name: 'Poistetaanko osaamistarve?' })).toBeVisible();
    // Not the remove button: a second Enter must not remove the demand
    expect(within(dialog).getByText(/2 henkilöä lisätty projektiin\./)).toHaveFocus();
    expect(removals).toBe(0);
    await user.click(within(dialog).getByRole('button', { name: 'Poista tarve' }));
    expect(await screen.findByText('Osaamistarve poistettu.')).toBeVisible();
    expect(removals).toBe(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers to narrow the demand to what the added person does not bring, and keeps it when declined', async () => {
    let narrowed = 0;
    const user = setup({ instead: [added, getNarrowDemandMockHandler(() => { narrowed++; return demand; })] });
    const question = await takePetri(user);
    // Not a button: a second Enter must not narrow the demand
    expect(question.getByText(/^Petri Leinonen on nyt projektissa\./)).toHaveFocus();
    expect(question.getByRole('list')).toHaveTextContent('java✓ Petri täyttää');
    expect(question.getByRole('list')).toHaveTextContent('pythonjää tarpeeseen');
    expect(question.getByText('Henkilöitä enintään 1, nyt 2.')).toBeInTheDocument();
    await user.click(question.getByRole('button', { name: 'Pidä ennallaan' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(narrowed).toBe(0);
    expect(demandCard().getByRole('button', { name: 'Poista ehto: java' })).toBeVisible();
  });

  it('shows the narrowed demand when the offer is accepted', async () => {
    let sent: unknown;
    const left = { ...demand, id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', people: 1, competences: [demand.competences[1]] };
    const user = setup({ instead: [added, getNarrowDemandMockHandler(async ({ request }) => {
      sent = await request.json();
      server.use(getGetDemandMockHandler({ demand: left }));
      return left;
    })] });
    // An unsaved change in the card is to the demand that narrowing replaces
    await user.click(await screen.findByRole('button', { name: 'Poista ehto: python' }));
    const question = await takePetri(user);
    await user.click(question.getByRole('button', { name: 'Rajaa tarve' }));
    expect(await screen.findByText('Osaamistarve rajattu.')).toBeInTheDocument();
    expect(sent).toEqual({ employeeId: found.teams[0].people[0].employeeId });
    expect(demandCard().queryByRole('button', { name: 'Poista ehto: java' })).not.toBeInTheDocument();
    expect(demandCard().getByRole('button', { name: 'Poista ehto: python' })).toBeVisible();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sopivat tekijät' })).toHaveFocus());
  });

  it('says that the person is in and the demand unchanged when narrowing fails', async () => {
    const user = setup({ instead: [added, getNarrowDemandMockHandler409({ title: 'Conflict', status: 409 })] });
    const question = await takePetri(user);
    await user.click(question.getByRole('button', { name: 'Rajaa tarve' }));
    expect(await question.findByText('Rajaus epäonnistui. Petri on projektissa ja tarve on ennallaan.')).toBeVisible();
    expect(question.getByRole('button', { name: 'Yritä uudelleen' })).toBeVisible();
    await user.click(question.getByRole('button', { name: 'Pidä ennallaan' }));
    expect(demandCard().getByRole('button', { name: 'Poista ehto: java' })).toBeVisible();
  });

  it('suggests removing the demand when the service finds nothing left of it', async () => {
    const user = setup({ instead: [added, getNarrowDemandMockHandler409(
      { title: 'Conflict', status: 409, type: 'urn:osaan:problem:demand-all-met' })] });
    const question = await takePetri(user);
    await user.click(question.getByRole('button', { name: 'Rajaa tarve' }));
    expect(await screen.findByRole('dialog', { name: 'Poistetaanko osaamistarve?' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Säilytä tarve' })).toBeVisible();
  });

  it('offers no narrowing to a team of one', async () => {
    const user = setup({ instead: [added] });
    const alone = (await screen.findByRole('heading', { name: 'Emilia Salonen' })).closest('li')!;
    expect(within(alone).getAllByRole('button')).toHaveLength(1);
    await user.click(within(alone).getByRole('button', { name: 'Ota projektiin' }));
    await user.selectOptions(allocationOf('Emilia Salonen'), '0');
    await user.click(screen.getByRole('button', { name: 'Lisää projektiin' }));
    expect(await screen.findByRole('dialog', { name: 'Poistetaanko osaamistarve?' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Rajaa tarve' })).not.toBeInTheDocument();
  });

  it.each([
    [3, 'java', 'Henkilöitä enintään 2, nyt 3.'],
    [2, 'java', 'Henkilöitä enintään 1, nyt 2.'],
    [1, 'java', 'Henkilöitä enintään 1, nyt 1.'],
    [3, 'both', 'Henkilöitä enintään 1, nyt 3.'],
  ])('shows a demand for %i narrowed by someone who has %s', async (people, has, change) => {
    const third = { skillId: '10000000-0000-0000-0000-000000000003', skillName: 'scrum', minimumRating: 4 };
    const petri = person(1, 'Petri', 'Leinonen', 100, has === 'both' ? [['java', 4], ['python', 4]] : [['java', 4]]);
    const user = setup({
      saved: { ...demand, people, competences: [...demand.competences, third] },
      teams: { ...found, teams: [{ people: [petri, found.teams[0].people[1]] }] }, instead: [added],
    });
    expect((await takePetri(user)).getByText(change)).toBeInTheDocument();
  });

  it.each([
    ['demand-nothing-met', 'Petri on projektissa, mutta ei enää täytä näitä osaamisia. Tarve on ennallaan.'],
    ['demand-changed', 'Tarve muuttui kesken kaiken, joten sitä ei rajattu. Petri on projektissa.'],
  ])('reads the demand again after %s and asks about what there is', async (problem, message) => {
    const newer = { ...demand, id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3', competences: [demand.competences[1]], people: 1 };
    const user = setup({ instead: [added, getNarrowDemandMockHandler409(() => {
      server.use(getGetDemandMockHandler({ demand: newer }));
      return { title: 'Conflict', status: 409, type: `urn:osaan:problem:${problem}` };
    })] });
    const question = await takePetri(user);
    await user.click(question.getByRole('button', { name: 'Rajaa tarve' }));
    expect(await question.findByText(message)).toBeVisible();
    await waitFor(() => expect(question.getByRole('list')).not.toHaveTextContent('java'));
  });

  it('offers nobody alone when the project is full', async () => {
    setup({ memberCount: 10 });
    await screen.findByRole('heading', { name: 'Tiimi 1 · 2 henkilöä' });
    expect(screen.queryByRole('button', { name: /^Ota projektiin/ })).not.toBeInTheDocument();
  });

  it('offers one person of a team that is too large for the places left', async () => {
    setup({ memberCount: 9 });
    expect(await screen.findByRole('button', { name: 'Ota projektiin, Sari Niemi' })).toBeVisible();
  });
});
