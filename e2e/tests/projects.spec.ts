import { test, expect, type APIRequestContext, type Page } from "./support/test";
import { expectFocusInSight, tabTo } from "./support/keyboard";
import { accountMenu, authFile } from "./support/sign-in";

const createLabel = /^(create project|luo projekti)$/i;
const projectName = /^(project name|projektin nimi)$/i;
const projectDescription = /^(description|kuvaus)/i;
const projectsLabel = /^(projects|projektit)$/i;
const notFound = /^(page not found|sivua ei löydy)$/i;
const unknownId = "00000000-0000-4000-8000-000000000001";

const addByName = /^(add by name|lisää nimellä)$/i;
const employeeName = /^(employee name|työntekijän nimi)$/i;
const rosterName = /^(project members|projektin jäsenet)$/i;
const allocationName = /^(allocation|allokaatio)$/i;
const addToProject = /^(add to project|lisää projektiin)$/i;
const deleteProject = /^(delete project|poista projekti)$/i;
const cancel = /^(cancel|peruuta)$/i;
const save = /^(save|tallenna)$/i;
const person = "Liisa Laine";
const selectLiisa = /^(select|valitse) Liisa Laine$/i;
const removeLiisa = /^(remove|poista) Liisa Laine$/i;

// macOS WebKit's default Tab order skips buttons and links.
const tabKey = (browserName: string) => browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";

async function createProject(request: APIRequestContext, name: string) {
  await cleanProject(request, name);
  const response = await request.post("/api/projects", { data: { name, description: "Staffing project" } });
  expect(response.status()).toBe(201);
  return (await response.json() as { id: string }).id;
}

async function openCandidate(page: Page) {
  await page.getByRole("button", { name: addByName }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox", { name: employeeName }).fill(person);
  await dialog.getByRole("button", { name: selectLiisa }).click();
  await expect(dialog.getByRole("combobox", { name: allocationName })).toBeEnabled();
  return dialog;
}

async function confirmDeletion(page: Page, id: string) {
  await page.getByRole("button", { name: deleteProject }).click();
  await page.getByRole("dialog").getByRole("button", { name: deleteProject }).click();
  await expect(page).toHaveURL(/\/projects$/);
  expect((await page.request.get(`/api/projects/${id}`)).status()).toBe(404);
}

async function cleanProject(request: APIRequestContext, name: string) {
  const list = await request.get("/api/projects");
  expect(list.status()).toBe(200);
  const project = (await list.json()).find((project: { name: string }) => project.name === name);
  if (project) expect((await request.delete(`/api/projects/${project.id}`)).status()).toBe(204);
}

test.describe("projects as mikko", () => {
  test.use({ storageState: authFile("mikko") });

  test("creates a project with the keyboard and finds it on a fresh list", async ({ page, browserName }) => {
    const name = `e2e-projects-${browserName}`;
    const description = "Keyboard-created Osaan project";
    await cleanProject(page.request, name);
    try {
      await page.goto("/projects");
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      await expect(page.getByRole("navigation").getByRole("link", { name: projectsLabel })).toHaveCount(2);
      const create = page.getByRole("button", { name: createLabel });
      await tabTo(page, create, tabKey(browserName));
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      const nameField = dialog.getByRole("textbox", { name: projectName });
      await expect(nameField).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(create).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(nameField).toBeFocused();
      await page.keyboard.type(name);
      const descriptionField = dialog.getByRole("textbox", { name: projectDescription });
      await tabTo(page, descriptionField, tabKey(browserName));
      await page.keyboard.type(description);
      await tabTo(page, dialog.getByRole("button", { name: createLabel }), tabKey(browserName));
      await expectFocusInSight(page);
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(page.getByText(description)).toBeVisible();
      await page.goto("/projects");
      await page.reload();
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("adds at 60%, refuses a stale 50% in another project and releases the allocation", async ({ page, context, browserName }) => {
    const first = `e2e-staffing-first-${browserName}`;
    const second = `e2e-staffing-second-${browserName}`;
    const secondPage = await context.newPage();
    try {
      const firstId = await createProject(page.request, first);
      const secondId = await createProject(page.request, second);
      await secondPage.goto(`/projects/${secondId}`);
      const secondDialog = await openCandidate(secondPage);
      const attempted = secondDialog.getByRole("combobox", { name: allocationName });
      await attempted.selectOption("50");
      await page.goto(`/projects/${firstId}`);
      const dialog = await openCandidate(page);
      await dialog.getByRole("combobox", { name: allocationName }).selectOption("60");
      await dialog.getByRole("button", { name: addToProject }).click();
      const roster = page.getByRole("region", { name: rosterName });
      await expect(roster.getByText(/^60\s?%$/)).toBeVisible();

      const refused = secondPage.waitForResponse((response) =>
        response.url().endsWith(`/api/projects/${secondId}/members`) && response.request().method() === "POST");
      await secondDialog.getByRole("button", { name: addToProject }).click();
      expect((await refused).status()).toBe(409);
      await expect(secondDialog.getByRole("alert")).toHaveText(/(vapaana on 40|40\s?% is available)/i);
      await expect(attempted).toHaveValue("50");

      await roster.getByRole("button", { name: removeLiisa }).click();
      await expect(roster.getByText(person, { exact: true })).toHaveCount(0);
      await secondPage.reload();
      const refreshed = await openCandidate(secondPage);
      await expect(refreshed.getByRole("option", { name: /^100\s?%$/ })).toBeEnabled();
      await secondPage.close();
      await confirmDeletion(page, firstId);
      await page.getByRole("link", { name: new RegExp(second) }).click();
      await confirmDeletion(page, secondId);
    } finally {
      await cleanProject(page.request, first);
      await cleanProject(page.request, second);
      if (!secondPage.isClosed()) await secondPage.close();
    }
  });

  test("saves details and allocation through reloads and deletes only after confirmation", async ({ page, browserName }) => {
    const name = `e2e-edit-project-${browserName}`;
    const renamed = name + "-renamed";
    await cleanProject(page.request, renamed);
    try {
      const id = await createProject(page.request, name);
      await page.goto(`/projects/${id}`);
      const add = await openCandidate(page);
      await add.getByRole("combobox", { name: allocationName }).selectOption("20");
      await add.getByRole("button", { name: addToProject }).click();
      const roster = page.getByRole("region", { name: rosterName });
      await expect(roster.getByText(person, { exact: true })).toBeVisible();

      await page.getByRole("button", { name: /^(edit details|muokkaa tietoja)$/i }).click();
      const details = page.getByRole("dialog");
      await details.getByRole("textbox", { name: projectName }).fill(renamed);
      await details.getByRole("textbox", { name: projectDescription }).fill("Staffing details updated");
      await details.getByRole("button", { name: save }).click();
      await expect(page.getByRole("heading", { name: renamed, exact: true })).toBeVisible();

      await roster.getByRole("button", { name: /^(edit allocation for Liisa Laine|muokkaa henkilön Liisa Laine allokaatiota)$/i }).click();
      await roster.getByRole("combobox", { name: allocationName }).selectOption("40");
      await roster.getByRole("button", { name: save }).click();
      // Until the editor closes, its "40 %" option matches the text below too
      await expect(roster.getByRole("combobox", { name: allocationName })).toHaveCount(0);
      await expect(roster.getByText(/^40\s?%$/)).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: renamed, exact: true })).toBeVisible();
      await expect(page.getByText("Staffing details updated")).toBeVisible();
      await expect(roster.getByText(/^40\s?%$/)).toBeVisible();
      await page.goto("/projects");
      await page.reload();
      const link = page.getByRole("link", { name: new RegExp(renamed + ".*" + person) });
      await link.click();
      const deleteButton = page.getByRole("button", { name: deleteProject });
      await deleteButton.click();
      await page.getByRole("dialog").getByRole("button", { name: cancel }).click();
      await expect(deleteButton).toBeFocused();
      await expect(page.getByRole("heading", { name: renamed, exact: true })).toBeVisible();
      await confirmDeletion(page, id);
      await expect(page.getByRole("link", { name: new RegExp(renamed) })).toHaveCount(0);
    } finally {
      await cleanProject(page.request, name);
      await cleanProject(page.request, renamed);
    }
  });

  test("staffs a project with the keyboard and focuses the roster after each change", async ({ page, browserName }) => {
    const name = `e2e-staffing-keyboard-${browserName}`;
    try {
      const id = await createProject(page.request, name);
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(`/projects/${id}`);
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      await tabTo(page, page.getByRole("button", { name: addByName }), tabKey(browserName));
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("searchbox", { name: employeeName })).toBeFocused();
      await page.keyboard.type(person);
      await tabTo(page, dialog.getByRole("button", { name: selectLiisa }), tabKey(browserName));
      await page.keyboard.press("Enter");
      const add = dialog.getByRole("button", { name: addToProject });
      await expect(add).toBeEnabled();
      await tabTo(page, add, tabKey(browserName));
      await page.keyboard.press("Enter");

      const roster = page.getByRole("region", { name: rosterName });
      const heading = roster.getByRole("heading", { name: rosterName });
      await expect(heading).toBeFocused();
      await expectFocusInSight(page);
      const disclosure = roster.getByText(new RegExp(`^(skills|osaamiset), ${person}$`, "i"));
      await tabTo(page, roster.getByRole("link", { name: person }), tabKey(browserName));
      await tabTo(page, disclosure, tabKey(browserName));
      await page.keyboard.press("Enter");
      await expect(roster.getByText(/^react$/i)).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(roster.getByText(/^react$/i)).not.toBeVisible();
      await tabTo(page, roster.getByRole("button", { name: removeLiisa }), tabKey(browserName));
      await page.keyboard.press("Enter");
      await expect(heading).toBeFocused();
      await expectFocusInSight(page);
      await expect(disclosure).toHaveCount(0);
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("deletes a project with the keyboard and focuses the project list's heading", async ({ page, browserName }) => {
    const name = `e2e-delete-keyboard-${browserName}`;
    try {
      const id = await createProject(page.request, name);
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(`/projects/${id}`);
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      await tabTo(page, page.getByRole("button", { name: deleteProject }), tabKey(browserName));
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: cancel })).toBeFocused();
      await tabTo(page, dialog.getByRole("button", { name: deleteProject }), tabKey(browserName));
      await page.keyboard.press("Enter");

      await expect(page).toHaveURL(/\/projects$/);
      await expect(page.getByRole("heading", { name: /^(my projects|omat projektit)$/i })).toBeFocused();
      await expectFocusInSight(page);
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("opens a colleague's profile from a project's people", async ({ page, browserName }) => {
    const name = `e2e-profile-link-${browserName}`;
    try {
      const id = await createProject(page.request, name);
      const found = await page.request.get(`/api/employees/by-name?name=${encodeURIComponent(person)}`);
      const [{ id: employeeId }] = await found.json() as { id: string }[];
      // No share of their time: the other tests count how much of Liisa's is free
      const added = await page.request.post(`/api/projects/${id}/members`, { data: { employeeId, allocation: 0 } });
      expect(added.status()).toBe(201);

      await page.goto(`/projects/${id}`);
      await page.getByRole("region", { name: rosterName }).getByRole("link", { name: person }).click();

      await expect(page).toHaveURL(new RegExp(`/profile/${employeeId}$`));
      await expect(page.getByRole("heading", { level: 1, name: person })).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("adds a demand with the keyboard, sees its teams and removes it", async ({ page, browserName }) => {
    const name = `e2e-demand-${browserName}`;
    const key = tabKey(browserName);
    try {
      const id = await createProject(page.request, name);
      await page.goto(`/projects/${id}`);
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      const demand = page.getByRole("region", { name: /^(demand|osaamistarve)$/i });
      const field = demand.getByRole("combobox", { name: /^(add a skill|lisää osaaminen)$/i });
      for (const skill of ["java", "python", "scrum"]) {
        await tabTo(page, field, key);
        await page.keyboard.type(skill);
        const option = demand.getByRole("option", { name: skill, exact: true });
        await expect(option).toBeVisible();
        // The catalog has other skills with the word in their name, some listed first
        await expect(async () => {
          await page.keyboard.press("ArrowDown");
          await expect(option).toHaveAttribute("aria-selected", "true", { timeout: 200 });
        }).toPass();
        await page.keyboard.press("Enter");
        const levels = demand.getByRole("group", { name: new RegExp(`(minimum level|vähimmäistaso): ${skill}$`, "i") });
        // The new skill's level has the focus, so the next one up is a Tab away
        await expect(levels.getByRole("button", { name: /^3 / })).toBeFocused();
        await page.keyboard.press(key);
        await page.keyboard.press("Enter");
        await expect(levels.getByRole("button", { name: /^4 / })).toHaveAttribute("aria-pressed", "true");
      }
      const more = demand.getByRole("button", { name: /^(more people|lisää henkilöitä)$/i });
      await tabTo(page, more, key);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await expect(demand.getByRole("group", { name: /^(people, at most|henkilöitä enintään)$/i }).getByRole("status")).toHaveText("3");
      await tabTo(page, demand.getByRole("button", { name: /^(save demand|tallenna tarve)$/i }), key);
      await page.keyboard.press("Enter");

      const teams = page.getByRole("region", { name: /^(who fits|sopivat tekijät)$/i }).locator("ol > li");
      await expect(teams).toHaveCount(3);
      for (const [index, first] of ["Petri Leinonen", "Emilia Salonen", "Jari Mäkinen"].entries()) {
        await expect(teams.nth(index)).toContainText(first);
        await expect(teams.nth(index)).toContainText("Sari Niemi");
      }

      await tabTo(page, demand.getByRole("button", { name: /^(remove demand|poista tarve)$/i }), key);
      await page.keyboard.press("Enter");
      await expect(demand.getByRole("heading")).toBeFocused();
      await expectFocusInSight(page);
      await expect(teams).toHaveCount(0);
      await page.reload();
      await expect(page.getByText(/^(save the demand to see who fits|tallenna osaamistarve, niin näet sopivat tekijät)\.$/i)).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("takes a matching team in, removes the demand and keeps both people", async ({ page, browserName }) => {
    const name = `e2e-team-${browserName}`;
    try {
      const id = await createProject(page.request, name);
      const competences = await Promise.all(["java", "python"].map(async (skill) => {
        const found = await (await page.request.get(`/api/skills?query=${skill}`)).json() as { skills: { id: string; name: string }[] };
        return { skillId: found.skills.find((known) => known.name === skill)!.id, minimumRating: 4 };
      }));
      expect((await page.request.put(`/api/projects/${id}/demand`, { data: { people: 2, competences } })).status()).toBe(200);
      await page.goto(`/projects/${id}`);

      const teams = page.getByRole("region", { name: /^(who fits|sopivat tekijät)$/i }).locator("ol > li");
      const team = teams.filter({ hasText: "Petri Leinonen" }).filter({ hasText: "Sari Niemi" });
      await team.getByRole("button", { name: /^(take the team in|ota tiimi projektiin)$/i }).click();
      const dialog = page.getByRole("dialog");
      // Small shares: the other projects of these people are shared with the dev database
      await dialog.getByRole("combobox", { name: /Petri Leinonen$/ }).selectOption("10");
      await dialog.getByRole("combobox", { name: /Sari Niemi$/ }).selectOption("0");
      await dialog.getByRole("button", { name: /^(add 2 people to the project|lisää 2 henkilöä projektiin)$/i }).click();
      await dialog.getByRole("button", { name: /^(remove demand|poista tarve)$/i }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^(remove demand|poista tarve)$/i })).toHaveCount(0);

      await page.reload();
      const roster = page.getByRole("region", { name: rosterName });
      await expect(roster.getByRole("listitem").filter({ hasText: "Petri Leinonen" })).toContainText(/10\s?%/);
      await expect(roster.getByRole("listitem").filter({ hasText: "Sari Niemi" })).toContainText(/(^|\D)0\s?%/);
      await expect(page.getByText(/^(save the demand to see who fits|tallenna osaamistarve, niin näet sopivat tekijät)\.$/i)).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("takes one person from a team in and narrows the demand to what is still missing", async ({ page, browserName }) => {
    const name = `e2e-narrow-${browserName}`;
    try {
      const id = await createProject(page.request, name);
      const competences = await Promise.all(["java", "python", "scrum"].map(async (skill) => {
        const found = await (await page.request.get(`/api/skills?query=${skill}`)).json() as { skills: { id: string; name: string }[] };
        return { skillId: found.skills.find((known) => known.name === skill)!.id, minimumRating: 4 };
      }));
      expect((await page.request.put(`/api/projects/${id}/demand`, { data: { people: 3, competences } })).status()).toBe(200);
      await page.goto(`/projects/${id}`);

      const teams = page.getByRole("region", { name: /^(who fits|sopivat tekijät)$/i }).locator("ol > li");
      const team = teams.filter({ hasText: "Emilia Salonen" }).filter({ hasText: "Sari Niemi" });
      await team.getByRole("button", { name: /^(take into project|ota projektiin) ?, Emilia Salonen$/i }).click();
      const dialog = page.getByRole("dialog");
      // A small share: the other projects of these people are shared with the dev database
      await dialog.getByRole("combobox", { name: /Emilia Salonen$/ }).selectOption("10");
      await dialog.getByRole("button", { name: addToProject }).click();
      await dialog.getByRole("button", { name: /^(narrow demand|rajaa tarve)$/i }).click();
      await expect(dialog).toHaveCount(0);

      // Read again, so that this is what the service holds
      await page.reload();
      await expect(page.getByRole("region", { name: rosterName }).getByRole("listitem").filter({ hasText: "Emilia Salonen" }))
        .toContainText(/10\s?%/);
      const demand = page.getByRole("region", { name: /^(demand|osaamistarve)$/i });
      await expect(demand.getByRole("group", { name: /(minimum level|vähimmäistaso): /i })).toHaveCount(1);
      await expect(demand.getByRole("group", { name: /(minimum level|vähimmäistaso): python$/i })).toBeVisible();
      await expect(demand.getByRole("group", { name: /^(people, at most|henkilöitä enintään)$/i }).getByRole("status")).toHaveText("1");
      await expect(teams).toHaveCount(1);
      await expect(teams.getByRole("heading", { name: "Sari Niemi", exact: true })).toBeVisible();
    } finally {
      await cleanProject(page.request, name);
    }
  });

  test("another manager's project looks the same as an unknown project", async ({ page, browser, browserName }) => {
    const sari = await browser.newContext({ storageState: authFile("sari"), baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: true });
    const name = `e2e-projects-owner-${browserName}`;
    const description = "Only Sari can see this project";
    try {
      await cleanProject(sari.request, name);
      const response = await sari.request.post("/api/projects", { data: { name, description } });
      expect(response.status()).toBe(201);
      const project: { id: string } = await response.json();
      const ownerPage = await sari.newPage();
      await ownerPage.goto(`/projects/${project.id}`);
      await expect(ownerPage.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(ownerPage.getByText(description)).toBeVisible();
      for (const id of [project.id, unknownId]) {
        await page.goto(`/projects/${id}`);
        await expect(page.getByRole("heading", { level: 1, name: notFound })).toBeVisible();
        expect((await page.request.get(`/api/projects/${id}`)).status()).toBe(404);
      }
    } finally {
      try {
        await cleanProject(sari.request, name);
      } finally {
        await sari.close();
      }
    }
  });
});

test.describe("projects as liisa", () => {
  test.use({ storageState: authFile("liisa") });

  test("the navigation hides Projects and both pages return 404", async ({ page }) => {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      const managerCheck = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/manager");
      await page.goto("/");
      await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
      const permissions = await managerCheck;
      expect(await permissions.json()).toMatchObject({ isManager: false });
      await expect(page.getByRole("link", { name: projectsLabel })).toHaveCount(0);
    }
    expect((await page.request.get("/api/employees/by-name?name=Liisa")).status()).toBe(404);
    for (const path of ["/projects", `/projects/${unknownId}`]) {
      expect((await page.goto(path))?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1, name: notFound })).toBeVisible();
    }
  });
});
