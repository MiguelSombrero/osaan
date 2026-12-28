import { test, expect, type Page, type Route, type Locator } from "./support/test";
import { expectNoViolations } from "./support/a11y";
import { expectFocusInSight, tabTo } from "./support/keyboard";
import {
  accountMenu,
  authFile,
  phoneMenu,
  signIn,
  signInButton,
  signOut,
  userMenu,
} from "./support/sign-in";

// The accessibility gate: WCAG 2.2 AA on every page of osaan-ui. A new page or state is added to
// `scenes`. No axe rule is turned off and no element excluded without the PO's approval.
const searchSkills = /^(search skills…|hae osaamisia…)$/i;
const addSkill = /^(add a skill…|lisää osaaminen…)$/i;
const saveProfile = /^(save profile|tallenna profiili)$/i;
const profileSaved = /(profile saved|profiili tallennettu)/i;
const searchEmployees = /^(search employees|hae työntekijöitä)$/i;
const addToTeam = /^(add to team|lisää tiimiin)/i;
const openTeam = /^(my team|tiimini)/i;
const subscribeSearch = /^(subscribe to search|tilaa haku)$/i;
const subscribedSearch = /^(subscribed search|tilattu haku)$/i;
const subscribedButton = /^(subscribed|tilattu)$/i;
const subscriptionAdded = /(subscription added|tilaus lisätty)/i;
const subscriptionRemoved = /(subscription removed|tilaus poistettu)/i;
const addFailed = /(could not add the subscription|tilausta ei voitu lisätä)/i;
const noSubscriptions = /^(no subscriptions\.|ei tilauksia\.)$/i;
const loadingSubscriptions = /(loading subscriptions|ladataan tilauksia)/i;
const removeSubscription = /^(remove subscription|poista tilaus)/i;
const findTalent = /^(find talent|etsi osaajia)$/i;
const home = /^(home|etusivu)$/i;
const skipToContent = /^(skip to content|siirry sisältöön)$/i;
const mySkills = /^(my skills|osaamiseni)$/i;
const deleteSkill = /^(remove .+|poista .+)$/i;
const confirmDelete = /^(remove|poista)$/i;
const cancel = /^(cancel|peruuta)$/i;
const rate = (level: number) => new RegExp(`^${level} — `);
// The phone's button in the title band, which opens the competences over the page
const openCompetencesSheet = /^(your competences|osaamisesi)( \(\d+\))?$/i;

type User = "mikko" | "petri" | null;

interface Scene {
  name: string;
  user: User;
  scanAt320?: boolean;
  /** Opens the state and waits until it is shown, so that no spinner is scanned in its place */
  open: (page: Page) => Promise<void>;
}

// The state of a list is forced at the BFF, so that no test depends on or changes shared data
const answerWith = (status: number, body: unknown) => (route: Route) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const failure = answerWith(500, { title: "Internal Server Error", status: 500 });

const patched = (change: (body: any) => any) => async (route: Route) => {
  const response = await route.fetch();
  await route.fulfill({ response, json: change(await response.json()) });
};

const aSubscription = {
  id: "00000000-0000-0000-0000-000000000001",
  conditions: [{ skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5", skillName: "java", minRating: 4 }],
  email: "mikko.virtanen@example.com",
  createdAt: "2026-01-01T00:00:00Z",
};

// A subscription of two conditions: the real java and docker of the catalogue
const aSubscriptionOfTwo = {
  ...aSubscription,
  id: "00000000-0000-0000-0000-000000000003",
  conditions: [
    { skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5", skillName: "java", minRating: 4 },
    { skillId: "1e2f3a4b-5c6d-7e8f-9a0b-2c3d4e5f6a7b", skillName: "docker", minRating: 3 },
  ],
};

const aProject = {
  id: "00000000-0000-0000-0000-000000000004",
  name: "Käyttöliittymän uudistus",
  description: "Osaanin käyttöliittymän suunnittelu ja toteutus.",
  memberCount: 1,
  members: [{
    employeeId: "00000000-0000-0000-0000-000000000005",
    firstName: "Jari",
    lastName: "Mäkinen",
    allocation: 100,
  }],
};

const aCandidate = {
  id: "00000000-0000-0000-0000-000000000006",
  firstName: "Liisa",
  lastName: "Laine",
  email: "liisa.laine@example.com",
};
const projectAdd = /^(add by name|lisää nimellä)$/i;
const projectEmployeeName = /^(employee name|työntekijän nimi)$/i;
const projectAllocation = /^(allocation|allokaatio)$/i;

// Answered at the BFF: a long name and address, which must reflow
const colleagueId = "00000000-0000-0000-0000-000000000008";
const aColleague = {
  firstName: "Aleksanteri-Aleksi",
  lastName: "Pitkäsukunimenhaltija",
  email: "aleksanteri-aleksi.pitkasukunimenhaltija@example.com",
  competences: [{ id: colleagueId, skillName: "java", rating: 5 }, { id: aProject.id, skillName: "docker", rating: 2 }],
};

// Rises, a fall and a rating from before history was kept
const aHistory = [{
  competenceId: colleagueId,
  ratings: [
    { rating: 2, ratedAt: null },
    { rating: 4, ratedAt: "2026-04-03T12:00:00Z" },
    { rating: 3, ratedAt: "2026-06-17T12:00:00Z" },
    { rating: 5, ratedAt: "2026-09-01T12:00:00Z" },
  ],
}];

async function openHistory(page: Page) {
  await page.getByRole("main").getByRole("button", { name: /(show history|näytä historia)$/i }).first().click();
  await expect(page.getByRole("list", { name: /: (history|muutoshistoria)$/i })).toBeVisible();
}

async function showColleague(page: Page, answer: (route: Route) => Promise<void>, id = colleagueId) {
  await page.route(`**/api/competences/employees/${id}`, answer);
  await page.goto(`/profile/${id}`);
}

const javaCondition = { skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5", skillName: "java", minimumRating: 4 };
const aDemand = { id: "00000000-0000-0000-0000-000000000007", people: 1, competences: [javaCondition] };
// A team that fits, and one larger than the single place left
const someTeams = {
  teams: [1, 2].map((size) => ({
    people: Array.from({ length: size }, (_, index) => ({
      employeeId: `00000000-0000-0000-0000-0000000000${size}${index}`,
      firstName: "Aleksanteri-Aleksi", lastName: "Pitkäsukunimenhaltija", free: index * 100,
      competences: [{ skillId: javaCondition.skillId, skillName: "java", rating: 5 }],
    })),
  })),
  more: true,
  unmetCompetences: [],
};
const noTeams = { teams: [], more: false, unmetCompetences: [javaCondition] };

async function showProject(page: Page, members: typeof aProject.members, demand: typeof aDemand | null = null, teams: object = noTeams) {
  await page.route(`**/api/projects/${aProject.id}/demand`, answerWith(200, { demand }));
  await page.route(`**/api/projects/${aProject.id}/demand/teams`, answerWith(200, teams));
  await page.route(`**/api/projects/${aProject.id}`, answerWith(200, {
    ...aProject, members, memberCount: members.length,
  }));
  await page.route("**/api/competences/employees?*", answerWith(200, [
    { employeeId: aProject.members[0].employeeId, competences: [{ id: aProject.id, skillName: "Java", rating: 4 }] },
    { employeeId: aCandidate.id, competences: [{ id: aProject.id, skillName: "React", rating: 5 }] },
  ]));
  await visit(page, `/projects/${aProject.id}`);
  await expect(page.getByRole("heading", { name: aProject.name })).toBeVisible();
}

// A team of two that fits, its dialog open; `answer` is what the service says to the take-in
async function showTeamDialog(page: Page, answer?: { status: number; body: object }) {
  await showProject(page, [], aDemand, someTeams);
  if (answer) await page.route(`**/api/projects/${aProject.id}/members/team`, answerWith(answer.status, answer.body));
  await page.getByRole("button", { name: /^(take the team in|ota tiimi projektiin)$/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox")).toHaveCount(2);
  return dialog;
}

// One of a team of two, for a demand that they meet only in part
async function showOnePersonDialog(page: Page) {
  const demand = { ...aDemand, people: 2, competences: [javaCondition, { ...javaCondition, skillId: aDemand.id, skillName: "python" }] };
  await showProject(page, [], demand, someTeams);
  await page.route(`**/api/projects/${aProject.id}/members/team`, answerWith(201, []));
  await page.getByRole("button", { name: /^(take into project|ota projektiin) ?, /i }).first().click();
  return page.getByRole("dialog");
}

async function submitTeam(dialog: Locator) {
  for (const field of await dialog.getByRole("combobox").all()) await field.selectOption("0");
  await dialog.getByRole("button", { name: /^(add 2 people to the project|lisää 2 henkilöä projektiin)$/i }).click();
}

async function showProjectCandidate(page: Page, conflicting = false) {
  let free = 100;
  await page.route("**/api/employees/by-name?*", answerWith(200, [aCandidate]));
  await page.route("**/api/projects/availability?*", (route) =>
    answerWith(200, [{ employeeId: aCandidate.id, free }])(route));
  await page.route(`**/api/projects/${aProject.id}/members`, async (route) => {
    free = 40;
    await route.fulfill({ status: 409, contentType: "application/problem+json", json: {
      type: "urn:osaan:problem:allocation-capacity-exceeded", status: 409, title: "Conflict",
    } });
  });
  await showProject(page, []);
  await page.getByRole("button", { name: projectAdd }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox", { name: projectEmployeeName }).fill("Liisa");
  const select = dialog.getByRole("button", { name: /^(select|valitse) Liisa Laine$/i });
  await expect(select).toBeVisible();
  await expect(dialog.getByText("React", { exact: true })).toBeVisible();
  if (conflicting) {
    await select.click();
    await dialog.getByRole("combobox", { name: projectAllocation }).selectOption("50");
    await dialog.getByRole("button", { name: /^(add to project|lisää projektiin)$/i }).click();
    await expect(dialog.getByRole("alert")).toHaveText(/(vapaana on 40|40\s?% is available)/i);
  }
}

// A name no skill has, and what the service would answer to adding it. Nothing is written
const unknownSkill = "e2e-ei-ole";
const anAddedSkill = {
  id: "00000000-0000-0000-0000-000000000008",
  name: unknownSkill,
  source: "USER",
  approved: false,
};
const addUnknownSkill = new RegExp(`^(add|lisää) “${unknownSkill}”$`, "i");

async function searchUnknownSkill(page: Page) {
  await openCompetences(page);
  await page.getByPlaceholder(searchSkills).fill(unknownSkill);
  await expect(page.getByRole("button", { name: addUnknownSkill })).toBeVisible();
}

const answerAdd = (page: Page) =>
  page.route("**/api/skills", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 201, json: anAddedSkill }) : route.fallback(),
  );

const aRating = {
  employeeId: "00000000-0000-0000-0000-000000000002",
  firstName: "Jari",
  lastName: "Mäkinen",
  skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5",
  skillName: "java",
  rating: 4,
  ratedAt: "2026-01-01T00:00:00Z",
};
const update = /( updated |päivitti osaamisen)/i;
const yourSubscriptions = /^(your subscriptions|tilauksesi)/i;
const createProfile = /^(create your competence profile|luo osaamisprofiili)$/i;
const firstProject = /^(create your first project|luo ensimmäinen projektisi)$/i;
const noProfile = { employee: null, competences: [] };
const someMatches = Array.from({ length: 7 }, (_, index) => ({
  id: `00000000-0000-0000-0000-00000000002${index}`,
  firstName: "Aleksanteri-Aleksi",
  lastName: "Pitkäsukunimenhaltija",
  skills: [{ skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5", skillName: "java", rating: 5 }],
}));

// The account menu shows once the page is interactive, so what is typed or clicked is not lost
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
}

const loadFailed = (page: Page) =>
  page.getByRole("main").getByText(/(failed|could not|epäonnistui)/i).filter({ visible: true }).first();

const onPhone = (page: Page) => page.viewportSize()!.width < 768;

async function openCompetences(page: Page) {
  await visit(page, "/competences");
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  // The competences have loaded: beside the catalogue, or counted on the phone's button
  if (onPhone(page)) await expect(page.getByRole("button", { name: /\(\d+\)$/ })).toBeVisible();
  else await expect(page.getByRole("button", { name: deleteSkill }).first()).toBeAttached();
}

async function showCompetences(page: Page) {
  if (onPhone(page)) await page.getByRole("button", { name: openCompetencesSheet }).click();
}

async function chooseJava(page: Page, level: number) {
  await page.getByPlaceholder(addSkill).fill("java");
  await page.getByRole("option", { name: "java", exact: true }).click();
  await page.getByRole("button", { name: rate(level) }).click();
}

// The subscriptions' side panel is folded on a phone until it is opened
async function openSubscriptions(page: Page) {
  if (onPhone(page)) await page.getByRole("button", { name: yourSubscriptions }).click();
}

// A subscriptions list that answers like the service: what was posted is listed afterwards
async function serveSubscriptions(page: Page, start: unknown[] = []) {
  let list = start;
  await page.route("**/api/subscriptions", async (route) => {
    if (route.request().method() === "POST") {
      // The scenes subscribe to java alone
      const posted = route.request().postDataJSON();
      const created = {
        ...aSubscription,
        conditions: posted.conditions.map((c: object) => ({ ...c, skillName: "java" })),
      };
      list = [...list, created];
      return route.fulfill({ status: 201, json: created });
    }
    return route.fulfill({ json: list });
  });
}

async function searchJava(page: Page) {
  await visit(page, "/manager");
  await chooseJava(page, 3);
  await page.getByRole("button", { name: searchEmployees }).click();
  await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
}

const scenes: Scene[] = [
  {
    name: "home, signed out",
    user: null,
    open: async (page) => {
      await page.goto("/");
      await expect(page.getByRole("button", { name: signInButton }).first()).toBeEnabled();
    },
  },
  {
    name: "sign-in redirect",
    user: null,
    open: async (page) => {
      // Never answered, so the page stays where it is before Keycloak
      await page.route("**/api/auth/sign-in/social", () => {});
      await page.goto("/auth/signin");
      await expect(page.getByRole("heading", { level: 1, name: /^(signing you in|kirjaudutaan sisään)$/i })).toBeVisible();
    },
  },
  {
    name: "sign-in error",
    user: null,
    open: async (page) => {
      await page.goto("/auth/error?error=server_error");
      await expect(page.getByRole("heading", { level: 1, name: /^(sign-in failed|kirjautuminen ei onnistunut)$/i })).toBeVisible();
    },
  },
  {
    name: "home, a manager with updates and a subscription",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, [aRating]));
      await page.route("**/api/subscriptions", answerWith(200, [aSubscription]));
      await page.route("**/api/employees/search**", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: update })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: /0 (matches|osaajaa).*java/i })).toBeVisible();
    },
  },
  {
    name: "home, nothing to show",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, []));
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByText(/(no subscriptions yet|ei ole vielä tilauksia)/i)).toBeVisible();
    },
  },
  {
    name: "home, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/recent", failure);
      await page.route("**/api/subscriptions", failure);
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(2, { timeout: 30_000 });
    },
  },
  {
    name: "home, a plain user",
    user: "petri",
    open: async (page) => {
      await page.route("**/api/competences/recent", answerWith(200, [aRating]));
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: update })).toBeVisible();
      await expect(page.getByRole("heading", { name: yourSubscriptions })).toHaveCount(0);
    },
  },
  {
    name: "home, more matches than are shown",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, [aSubscription]));
      await page.route("**/api/employees/search**", answerWith(200, someMatches));
      await visit(page, "/");
      await expect(page.getByRole("main").getByRole("link", { name: /^2 (more matches|muuta osaajaa)$/i })).toBeAttached();
    },
  },
  {
    name: "home, the project invitation",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/projects", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByRole("heading", { name: firstProject })).toBeVisible();
    },
  },
  {
    name: "home, both invitations",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", answerWith(200, noProfile));
      await page.route("**/api/projects", answerWith(200, []));
      await visit(page, "/");
      await expect(page.getByRole("heading", { name: firstProject })).toBeVisible();
      await expect(page.getByRole("heading", { name: createProfile })).toBeVisible();
    },
  },
  {
    name: "home, the competence invitation to a plain user",
    user: "petri",
    open: async (page) => {
      await page.route("**/api/competences/me", answerWith(200, noProfile));
      await visit(page, "/");
      await expect(page.getByRole("heading", { name: createProfile })).toBeVisible();
    },
  },
  { name: "my skills", user: "mikko", open: openCompetences },
  {
    // The top bar's user menu at 1280 px, the bottom bar's sheet on a phone
    name: "my skills, account menu open",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await page.getByRole("button", { name: accountMenu }).click();
      await expect(page.getByRole("button", { name: "English" })).toBeVisible();
    },
  },
  {
    name: "my skills, a skill picked and the save dialog open",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      const card = page.getByRole("group").filter({ has: page.getByRole("checkbox") }).first();
      await card.getByRole("checkbox").click();
      await card.getByRole("button", { name: rate(3) }).click();
      await page.getByRole("button", { name: saveProfile }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    // At 1280 px the panel is on the page; on a phone it is a sheet over it
    name: "my skills, your competences",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await showCompetences(page);
      await expect(page.getByRole("button", { name: deleteSkill }).first()).toBeVisible();
    },
  },
  {
    name: "my skills, adding offered",
    user: "mikko",
    scanAt320: true,
    open: searchUnknownSkill,
  },
  {
    name: "my skills, a skill added",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await answerAdd(page);
      await searchUnknownSkill(page);
      await page.getByRole("button", { name: addUnknownSkill }).click();
      await expect(page.getByRole("group", { name: unknownSkill }).getByRole("checkbox")).toBeChecked();
    },
  },
  {
    name: "my skills, a competence waiting for approval",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", patched((profile) => ({
        ...profile,
        competences: profile.competences.map((c: object) => ({ ...c, approved: false })),
      })));
      await openCompetences(page);
      await showCompetences(page);
      await expect(page.getByText(/^(waiting for approval|odottaa hyväksyntää)$/i).filter({ visible: true }).first()).toBeVisible();
    },
  },
  {
    name: "my skills, delete asked",
    user: "mikko",
    open: async (page) => {
      await openCompetences(page);
      await showCompetences(page);
      await page.getByRole("button", { name: deleteSkill }).first().click();
      await expect(page.getByRole("button", { name: confirmDelete })).toBeVisible();
    },
  },
  {
    name: "my skills, empty",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, competences: [] })));
      await page.route("**/api/skills?**", patched((found) => ({ ...found, skills: [], totalElements: 0, totalPages: 0 })));
      await visit(page, "/competences");
      // The catalogue has answered, so that no spinner is scanned in its place
      await expect(page.getByText(/(no skills found|osaamisia ei löytynyt)/i).filter({ visible: true })).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await showCompetences(page);
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i).filter({ visible: true })).toBeVisible();
    },
  },
  {
    name: "my skills, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", failure);
      await page.route("**/api/skills?**", failure);
      await page.goto("/competences");
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "profile",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Mikko Virtanen" })).toBeVisible();
      await expect(page.getByRole("main").getByRole("img", { name: /^\d\/5 / }).first()).toBeVisible();
    },
  },
  {
    name: "profile, no skills saved",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, competences: [] })));
      await visit(page, "/profile");
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i)).toBeVisible();
    },
  },
  {
    name: "profile, no employee record yet",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/me", patched((own) => ({ ...own, employee: null })));
      await page.route("**/api/competences/me", patched((profile) => ({ ...profile, employee: null, competences: [] })));
      await visit(page, "/profile");
      await expect(page.getByRole("heading", { level: 1, name: "Mikko Virtanen" })).toBeVisible();
      await expect(page.getByText(/(no skills saved yet|et ole vielä tallentanut)/i)).toBeVisible();
    },
  },
  {
    name: "profile, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/me", failure);
      await page.goto("/profile");
      await expect(page.getByRole("button", { name: /^(try again|yritä uudelleen)$/i })).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "colleague profile",
    user: "petri",
    open: async (page) => {
      await showColleague(page, answerWith(200, aColleague));
      await expect(page.getByRole("heading", { level: 1, name: `${aColleague.firstName} ${aColleague.lastName}` })).toBeVisible();
    },
  },
  {
    name: "colleague profile, no skills saved",
    user: "petri",
    open: async (page) => {
      await showColleague(page, answerWith(200, { ...aColleague, competences: [] }));
      await expect(page.getByText(/^(no saved skills|ei tallennettuja osaamisia)\.$/i)).toBeVisible();
    },
  },
  {
    name: "colleague profile, unknown person",
    user: "petri",
    open: async (page) => {
      await showColleague(page, answerWith(404, { title: "Not Found", status: 404 }));
      await expect(page.getByRole("heading", { level: 1, name: /^(person not found|henkilöä ei löytynyt)$/i })).toBeVisible();
    },
  },
  {
    name: "colleague profile, failed",
    user: "petri",
    open: async (page) => {
      await showColleague(page, failure);
      await expect(page.getByRole("button", { name: /^(try again|yritä uudelleen)$/i })).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "profile, a history open",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/profile");
      await openHistory(page);
    },
  },
  {
    name: "colleague profile with a history open, as a manager",
    user: "mikko",
    open: async (page) => {
      await page.route(`**/api/competences/employees/${colleagueId}/history`, answerWith(200, aHistory));
      await showColleague(page, answerWith(200, aColleague));
      await openHistory(page);
    },
  },
  {
    name: "colleague profile, history failed",
    user: "mikko",
    open: async (page) => {
      await page.route(`**/api/competences/employees/${colleagueId}/history`, failure);
      await showColleague(page, answerWith(200, aColleague));
      await expect(page.getByText(/(history could not be loaded|muutoshistoriaa ei voitu hakea)/i)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "colleague profile, the user's own address",
    user: "mikko",
    open: async (page) => {
      const own = await (await page.request.get("/api/employees/me")).json();
      await page.goto(`/profile/${own.employee.id}`);
      await expect(page.getByRole("link", { name: /^(open your own profile|avaa oma profiilisi)$/i })).toBeVisible();
    },
  },
  {
    name: "find talent, before a search",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/manager");
      await expect(page.getByRole("button", { name: searchEmployees })).toBeVisible();
    },
  },
  {
    name: "find talent, several conditions",
    user: "mikko",
    open: async (page) => {
      await visit(page, "/manager");
      await chooseJava(page, 3);
      await page.getByPlaceholder(addSkill).fill("docker");
      await page.getByRole("option", { name: "docker", exact: true }).click();
      // Before searching: on a phone the box folds once there are results
      await expect(page.getByRole("button", { name: /^(remove condition|poista ehto): docker/i })).toBeVisible();
    },
  },
  {
    name: "find talent, results and team",
    user: "mikko",
    open: async (page) => {
      await searchJava(page);
      await page.getByRole("button", { name: addToTeam }).first().click();
      await expect(page.getByRole("button", { name: openTeam })).toContainText("1");
    },
  },
  {
    name: "find talent, team open",
    user: "mikko",
    open: async (page) => {
      await searchJava(page);
      await page.getByRole("button", { name: addToTeam }).first().click();
      await page.getByRole("button", { name: openTeam }).click();
      await expect(page.getByRole("article")).toBeVisible();
    },
  },
  {
    name: "find talent, nobody found",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/search**", answerWith(200, []));
      await visit(page, "/manager");
      await chooseJava(page, 5);
      await page.getByRole("button", { name: searchEmployees }).click();
      await expect(page.getByRole("button", { name: addToTeam })).toHaveCount(0);
      await page.waitForLoadState("networkidle");
    },
  },
  {
    name: "find talent, failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/employees/search**", failure);
      await visit(page, "/manager");
      await chooseJava(page, 3);
      await page.getByRole("button", { name: searchEmployees }).click();
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "find talent, with a subscription",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page, [aSubscription]);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByRole("list", { name: yourSubscriptions }).getByRole("button", { name: /^java/i })).toBeVisible();
    },
  },
  {
    name: "find talent, a subscription of several conditions picked",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page, [aSubscriptionOfTwo]);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await page.getByRole("list", { name: yourSubscriptions }).getByRole("button", { name: /^java.*docker/i }).click();
      await expect(page.getByText(subscribedSearch)).toBeVisible();
    },
  },
  {
    name: "find talent, a subscription picked",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page, [aSubscription]);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await page.getByRole("list", { name: yourSubscriptions }).getByRole("button", { name: /^java/i }).click();
      await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
      // The conditions are folded on a phone, so the results' header says it
      await expect(page.getByText(subscribedSearch)).toBeVisible();
    },
  },
  {
    name: "find talent, subscribed",
    user: "mikko",
    open: async (page) => {
      await serveSubscriptions(page);
      await visit(page, "/manager");
      await chooseJava(page, 4);
      await page.getByRole("button", { name: subscribeSearch }).click();
      await expect(page.getByRole("status").filter({ hasText: subscriptionAdded })).toBeVisible();
      await expect(page.getByRole("button", { name: subscribedButton })).toBeVisible();
    },
  },
  {
    name: "find talent, subscribing failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", (route) =>
        route.request().method() === "POST" ? failure(route) : answerWith(200, [])(route)
      );
      await visit(page, "/manager");
      await chooseJava(page, 4);
      await page.getByRole("button", { name: subscribeSearch }).click();
      await expect(page.getByRole("status").filter({ hasText: addFailed })).toBeVisible();
    },
  },
  {
    name: "find talent, no subscriptions",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", answerWith(200, []));
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByText(noSubscriptions)).toBeVisible();
    },
  },
  {
    name: "find talent, loading the subscriptions",
    user: "mikko",
    open: async (page) => {
      // Never answered, so the page stays loading
      await page.route("**/api/subscriptions", () => {});
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(page.getByText(loadingSubscriptions)).toBeVisible();
    },
  },
  {
    name: "find talent, subscriptions failed",
    user: "mikko",
    open: async (page) => {
      await page.route("**/api/subscriptions", failure);
      await visit(page, "/manager");
      await openSubscriptions(page);
      await expect(loadFailed(page)).toBeVisible({ timeout: 30_000 });
    },
  },
  {
    name: "projects, empty",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await page.route("**/api/projects", answerWith(200, []));
      await visit(page, "/projects");
      await expect(page.getByText(/^(you have no projects yet|sinulla ei vielä ole projekteja)\.$/i).filter({ visible: true })).toBeVisible();
    },
  },
  {
    name: "projects, list",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const longProject = { ...aProject, name: "Osaamisprofiilinhallinnanuudistamisprojekti".repeat(2) };
      await page.route("**/api/projects", answerWith(200, [longProject]));
      await visit(page, "/projects");
      await expect(page.getByRole("link", { name: new RegExp(longProject.name) })).toBeVisible();
    },
  },
  {
    name: "projects, create",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await page.route("**/api/projects", answerWith(200, [aProject]));
      await visit(page, "/projects");
      await page.getByRole("button", { name: /^(create project|luo projekti)$/i }).click();
      await expect(page.getByRole("dialog", { name: /^(new project|uusi projekti)$/i })).toBeVisible();
    },
  },
  {
    name: "project, empty",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await showProject(page, []);
      await expect(page.getByText(/^(the project has no members yet|projektissa ei ole vielä jäseniä)\.$/i)).toBeVisible();
    },
  },
  {
    name: "project, full with a competence profile open",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const members = Array.from({ length: 10 }, (_, index) => index === 0 ? aProject.members[0] : ({
        ...aProject.members[0], employeeId: "00000000-0000-0000-0000-0000000000" + (10 + index),
        firstName: "Aleksanteri-Aleksi", lastName: "Pitkäsukunimenhaltija " + index, allocation: 0,
      }));
      await showProject(page, members);
      await expect(page.getByRole("button", { name: projectAdd })).toBeDisabled();
      const roster = page.getByRole("region", { name: /^(project members|projektin jäsenet)$/i });
      await roster.getByText(/^(skills|osaamiset), Jari Mäkinen$/i).click();
      await expect(roster.getByText("Java", { exact: true })).toBeVisible();
    },
  },
  {
    name: "project, adding by name",
    user: "mikko",
    scanAt320: true,
    open: (page) => showProjectCandidate(page),
  },
  {
    name: "project, refused allocation",
    user: "mikko",
    scanAt320: true,
    open: (page) => showProjectCandidate(page, true),
  },
  {
    name: "project, demand with teams",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const members = Array.from({ length: 9 }, (_, index) => ({
        ...aProject.members[0], employeeId: "00000000-0000-0000-0000-0000000000" + (10 + index),
      }));
      await showProject(page, members, aDemand, someTeams);
      await expect(page.getByText(/^(does not fit|ei mahdu)/i)).toBeVisible();
    },
  },
  {
    name: "project, demand with no team",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await showProject(page, [], aDemand);
      await expect(page.getByText(/^(no team found|yhtään tiimiä ei löytynyt)$/i)).toBeVisible();
    },
  },
  {
    name: "project, demand being added",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      await showProject(page, []);
      await page.getByRole("combobox", { name: /^(add a skill|lisää osaaminen)$/i }).fill("java");
      await page.getByRole("option", { name: "java", exact: true }).click();
      await expect(page.getByRole("button", { name: /^(save demand|tallenna tarve)$/i })).toBeEnabled();
    },
  },
  {
    name: "project, adding a team with an allocation missing",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const dialog = await showTeamDialog(page);
      // Playwright will not click an aria-disabled button, which is pressed to say what is missing
      await dialog.getByRole("button", { name: /^(add 2 people to the project|lisää 2 henkilöä projektiin)$/i }).press("Enter");
      await expect(dialog.getByText(/^(choose an allocation\.|valitse allokaatio\.)$/i)).toHaveCount(2);
    },
  },
  {
    name: "project, refused team",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const [first, second] = someTeams.teams[1].people;
      const dialog = await showTeamDialog(page, { status: 409, body: {
        type: "urn:osaan:problem:team-refused", title: "Conflict", status: 409,
        refusals: [
          { employeeId: first.employeeId, problem: "urn:osaan:problem:allocation-capacity-exceeded", free: 0 },
          { employeeId: second.employeeId, problem: "urn:osaan:problem:employee-already-in-project", free: 100 },
        ],
      } });
      await submitTeam(dialog);
      await expect(dialog.getByRole("alert").first()).toContainText(/(nobody was added|ketään ei lisätty)/i);
    },
  },
  {
    name: "project, asking about the demand after a team",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const dialog = await showTeamDialog(page, { status: 201, body: [] });
      await submitTeam(dialog);
      await expect(dialog.getByRole("heading", { name: /^(remove the demand\?|poistetaanko osaamistarve\?)$/i })).toBeVisible();
    },
  },
  {
    name: "project, adding one person from a team",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const dialog = await showOnePersonDialog(page);
      await dialog.getByRole("button", { name: /^(add to project|lisää projektiin)$/i }).press("Enter");
      await expect(dialog.getByText(/^(choose an allocation\.|valitse allokaatio\.)$/i)).toHaveCount(1);
    },
  },
  {
    name: "project, offering to narrow the demand",
    user: "mikko",
    scanAt320: true,
    open: async (page) => {
      const dialog = await showOnePersonDialog(page);
      await dialog.getByRole("combobox").selectOption("0");
      await dialog.getByRole("button", { name: /^(add to project|lisää projektiin)$/i }).click();
      await expect(dialog.getByRole("heading", { name: /^(narrow the demand\?|rajataanko osaamistarve\?)$/i })).toBeVisible();
    },
  },
  {
    name: "sign-in unavailable",
    user: "mikko",
    open: async (page) => {
      await page.goto("/auth/unavailable");
      await expect(page.getByRole("heading", { level: 1, name: /^(service not responding|palvelu ei vastaa)$/i })).toBeVisible();
    },
  },
  {
    name: "no such page",
    user: "mikko",
    open: async (page) => {
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { level: 1, name: /^(page not found|sivua ei löydy)$/i })).toBeVisible();
    },
  },
];

const signedInScenes = (user: User) => scenes.filter((scene) => scene.user === user);

for (const user of [null, "mikko", "petri"] as User[]) {
  test.describe(`gate, ${user ?? "signed out"}`, () => {
    // axe reads the DOM and computed styles, which hardly differ between engines, and one
    // browser keeps the run in the cluster short
    test.skip(({ browserName }) => browserName !== "chromium", "scanned in Chromium only");
    if (user) test.use({ storageState: authFile(user) });
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const scene of signedInScenes(user)) {
      for (const width of scene.scanAt320 ? [320, 375, 1280] : [375, 1280]) {
        test(`${scene.name} passes the axe scan at ${width} px`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 });
          await scene.open(page);

          await expectNoViolations(page);
        });
      }

      test(`${scene.name} reflows at 320 px`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        await scene.open(page);

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      });
    }
  });
}

// Each browser project writes data of its own, on a user whose data no other test compares
const own = (skills: Record<string, string>) => skills[test.info().project.name];
const keyboardCompetence = { chromium: "heroku", firefox: "digitalocean", webkit: "conflict resolution" };
const keyboardSubscription = { chromium: "lean", firefox: "safe", webkit: "time management" };

// Other skills can contain the name, as javascript does java: arrow down until the skill itself is active
async function chooseSkill(page: Page, skill: string) {
  await page.keyboard.type(skill);
  await expect(page.getByRole("option", { name: skill, exact: true })).toBeVisible();
  const active = page.getByRole("option", { name: skill, exact: true, selected: true });
  for (let presses = 0; presses < 8 && (await active.count()) === 0; presses++) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(active).toHaveCount(1);
  await page.keyboard.press("Enter");
}

async function read(page: Page, path: string) {
  const response = await page.request.get(path);
  expect(response.status(), `GET ${path}`).toBe(200);
  return response.json();
}

async function removeKeyboardData(page: Page) {
  const profile = await read(page, "/api/competences/me");
  for (const competence of profile.competences.filter((c: any) => c.skillName === own(keyboardCompetence))) {
    await page.request.delete(`/api/competences/me/${competence.id}`);
  }
  const subscriptions = await read(page, "/api/subscriptions");
  for (const subscription of subscriptions.filter((s: any) => s.conditions.some((c: any) => c.skillName === own(keyboardSubscription)))) {
    await page.request.delete(`/api/subscriptions/${subscription.id}`);
  }
}

test.describe("keyboard only, as sari", () => {
  test.use({ storageState: authFile("sari") });
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await removeKeyboardData(page);
  });
  test.afterEach(async ({ page }) => {
    await removeKeyboardData(page);
  });

  test("skip past the navigation to the content", async ({ page }) => {
    await visit(page, "/competences");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: skipToContent })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("main")).toBeFocused();
  });

  test("rate, save, re-rate and delete a skill", async ({ page }) => {
    const skill = own(keyboardCompetence);
    await openCompetences(page);
    // A screen reader announces what is written into a live region that was already there, so this
    // one is held before the save and the notice must land in it. The save bar is the other one.
    const announced = (await page.getByRole("main").getByRole("status").first().elementHandle())!;

    // Down the whole list and back: both directions scroll controls in from an edge
    await tabTo(page, page.getByRole("checkbox").last());
    await tabTo(page, page.getByRole("link", { name: "Osaan" }), "Shift+Tab");

    await tabTo(page, page.getByPlaceholder(searchSkills));
    await page.keyboard.type(skill);
    const card = page.getByRole("group", { name: skill, exact: true });
    // Wait for the list to have narrowed, as a user would: Firefox crashes on a Tab during it
    await expect(page.getByRole("group").filter({ has: page.getByRole("checkbox") })).toHaveCount(1);
    await tabTo(page, card.getByRole("checkbox"));
    await page.keyboard.press("Space");
    await tabTo(page, card.getByRole("button", { name: rate(3) }));
    await page.keyboard.press("Enter");
    const save = page.getByRole("button", { name: saveProfile });
    await tabTo(page, save);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    // Gone from the DOM, not only hidden: the page hears of the close a frame later
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(save).toBeFocused();
    await page.keyboard.press("Enter");
    await tabTo(page, dialog.getByRole("button", { name: saveProfile }));
    await page.keyboard.press("Enter");
    await expect.poll(() => announced.textContent()).toMatch(profileSaved);

    const row = page.getByRole("listitem").filter({ has: page.getByText(skill, { exact: true }) });
    // Backwards: the save button that had focus is gone, and WebKit does not wrap round from the end
    const advancedLevel = row.getByRole("button", { name: /^(advanced|edistynyt)$/i });
    await tabTo(page, advancedLevel, "Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(row.getByText(/^(advanced|edistynyt)$/i)).toBeVisible();
    // The row has moved to its new place, with the focus
    await expect(advancedLevel).toBeFocused();
    await expectFocusInSight(page);
    await tabTo(page, row.getByRole("button", { name: new RegExp(`^(remove|poista) ${skill}$`, "i") }));
    await page.keyboard.press("Enter");
    // Focus moves into the confirm row, rather than falling to the page
    await expect(page.getByRole("button", { name: cancel })).toBeFocused();
    await tabTo(page, page.getByRole("button", { name: confirmDelete }));
    await page.keyboard.press("Enter");
    await expect(row).toHaveCount(0);
    // Focus goes on to what is left, rather than falling to the page
    await expect(page.locator("body")).not.toBeFocused();
  });

  test("add a skill the catalogue lacks and rate it", async ({ page }) => {
    await answerAdd(page);
    await openCompetences(page);

    await tabTo(page, page.getByPlaceholder(searchSkills));
    await page.keyboard.type(unknownSkill);
    await tabTo(page, page.getByRole("button", { name: addUnknownSkill }));
    await page.keyboard.press("Enter");

    // Focus lands on the added skill's rating, rather than falling to the page
    const card = page.getByRole("group", { name: unknownSkill });
    await expect(card.getByRole("button", { name: rate(1) })).toBeFocused();
    await expectFocusInSight(page);
    await tabTo(page, card.getByRole("button", { name: rate(3) }));
    await page.keyboard.press("Enter");
    await expect(card.getByRole("button", { name: rate(3) })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: saveProfile })).toBeEnabled();
  });

  test("find an employee by skill and add them to the team", async ({ page }) => {
    await openCompetences(page);
    await tabTo(page, page.getByRole("banner").getByRole("link", { name: findTalent }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/manager$/);

    await tabTo(page, page.getByPlaceholder(addSkill));
    await chooseSkill(page, "java");
    // The chosen skill is a condition now, with its level in focus
    await tabTo(page, page.getByRole("button", { name: rate(4) }));
    await page.keyboard.press("Space");
    await tabTo(page, page.getByRole("button", { name: searchEmployees }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: addToTeam }).first()).toBeVisible();
    await tabTo(page, page.getByRole("button", { name: addToTeam }).first());
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: openTeam }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("article")).toBeVisible();
  });

  test("subscribe to a search from Find talent and remove it", async ({ page }) => {
    const skill = own(keyboardSubscription);
    await visit(page, "/manager");

    await tabTo(page, page.getByPlaceholder(addSkill));
    await chooseSkill(page, skill);
    await tabTo(page, page.getByRole("button", { name: rate(4) }));
    await page.keyboard.press("Enter");
    const subscribe = page.getByRole("button", { name: subscribeSearch });
    await tabTo(page, subscribe);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: subscriptionAdded })).toBeVisible();
    // The button turns into "Subscribed" and keeps the focus
    await expect(page.getByRole("button", { name: subscribedButton })).toBeFocused();
    const subscriptions = page.getByRole("list", { name: yourSubscriptions });
    await expect(subscriptions.getByRole("button", { name: new RegExp(`^${skill}`, "i") })).toBeVisible();

    const remove = subscriptions.getByRole("button", { name: new RegExp(`${removeSubscription.source}: ${skill}`, "i") });
    await tabTo(page, remove);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: subscriptionRemoved })).toBeVisible();
    await expect(remove).toHaveCount(0);
    // Focus goes on to what is left, rather than falling to the page
    await expect(page.locator("body")).not.toBeFocused();
  });
});

test.describe("keyboard only, signing out", () => {
  // A session of its own in each test: signing out ends it
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "anna");
  });

  const signedOut = (page: Page) =>
    expect(page.getByRole("button", { name: signInButton }).first()).toBeVisible({ timeout: 30_000 });

  test("change the language and sign out from the user menu", async ({ page }) => {
    await tabTo(page, page.getByRole("button", { name: userMenu }));
    await page.keyboard.press("Enter");
    await tabTo(page, page.getByRole("button", { name: "English" }));
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await tabTo(page, page.getByRole("button", { name: signOut }));
    await page.keyboard.press("Enter");

    await signedOut(page);
  });

  test("follow every link of the phone navigation and sign out", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 375, height: 800 });
    const menu = page.getByRole("button", { name: phoneMenu });
    const sheet = page.getByRole("dialog");
    // What loads above the focused control would push it out of view
    const reload = () => page.reload({ waitUntil: "networkidle" });

    await reload();
    await tabTo(page, menu);
    await page.keyboard.press("Enter");
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(menu).toBeFocused();

    for (const [name, url] of [
      [findTalent, /\/manager$/],
      [home, /\/$/],
      [mySkills, /\/competences$/],
    ] as const) {
      // Each link from a freshly loaded page, so that Tab starts at its top
      await reload();
      await tabTo(page, menu);
      await page.keyboard.press("Enter");
      await tabTo(page, sheet.getByRole("link", { name }));
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(url);
      await expect(sheet).toHaveCount(0);
    }

    await reload();
    await tabTo(page, menu);
    await page.keyboard.press("Enter");
    await tabTo(page, sheet.getByRole("button", { name: signOut }));
    await page.keyboard.press("Enter");

    await signedOut(page);
  });
});
