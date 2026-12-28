import { test, expect, type APIRequestContext, type Page } from "./support/test";
import {
  deleteMail,
  mailClient,
  mailsTo,
  managerMail,
  newMailsTo,
  sendHistoricalMail,
} from "./support/mail";
import { addedSkillPrefix } from "./support/admin";
import {
  authFile,
  phoneMenu,
  signIn,
  signInButton,
  signOut,
  userMenu,
  waitForSignInSlot,
} from "./support/sign-in";

// osaan-ui renders in Finnish or English depending on the saved language,
// so every text match accepts both.
const mySkills = /^(my skills|osaamiseni)$/i;
const searchSkills = /^(search skills…|hae osaamisia…)$/i;
const addSkill = /^(add a skill…|lisää osaaminen…)$/i;
const yourCompetences = /^(your competences|osaamisesi)$/i;
const saveProfile = /^(save profile|tallenna profiili)$/i;
const profileSaved = /^(profile saved|profiili tallennettu)$/i;
const ratingUpdated = /(updated to advanced|päivitetty tasoksi edistynyt)$/i;
const familiar = /^(familiar|tuttu)$/i;
const advanced = /^(advanced|edistynyt)$/i;
const findTalent = /^(find talent|etsi osaajia)$/i;
const addSkillCondition = /^(add a skill…|lisää osaaminen…)$/i;
const subscribeSearch = /^(subscribe to search|tilaa haku)$/i;
const subscriptionAdded = /(subscription added|tilaus lisätty)/i;
const subscribedSearch = /^(subscribed search|tilattu haku)$/i;
const yourSubscriptions = /^(your subscriptions|tilauksesi)$/i;
const removeSubscription = /^(remove subscription|poista tilaus)/i;
const nobodyFound = /^(no employees found|työntekijöitä ei löytynyt)$/i;
const searchEmployees = /^(search employees|hae työntekijöitä)$/i;
const changeLanguage = /^(fi|en), (change language|vaihda kieli)$/i;
const userMenuPanel = /^(user menu|käyttäjävalikko)$/i;

// A rating dot in a form is named like "4 — Advanced".
const rate = (level: number) => new RegExp(`^${level} — `);

// The write tests share the dev database, so each browser project writes only data of its own,
// and each run first removes what an interrupted one left behind.
// Competences: petri's competence in a catalog skill that no seeded profile has.
const testCompetenceSkills: Record<string, string> = {
  chromium: "matlab",
  firefox: "ruby",
  webkit: "scala",
};
// Subscriptions: mikko's watch on a catalog skill that no other test uses.
const testSubscriptionSkills: Record<string, string> = {
  chromium: "cucumber",
  firefox: "mocha",
  webkit: "selenium",
};

const waiting = /^(waiting for approval|odottaa hyväksyntää)$/i;

// The session of a user that osaan-ui.setup.ts signed in, opened on its start page
async function openSignedIn(page: Page) {
  await page.goto("/competences");
  await expect(page.getByRole("button", { name: userMenu })).toBeVisible();
}

function skillCard(page: Page, skill: string) {
  // The card: the skill's checkbox and, once checked, its rating
  return page.getByRole("group", { name: skill, exact: true });
}

// A signed-in browser page, or a request context signed in without one
type Requester = { request: APIRequestContext };

interface Competence {
  id: string;
  skillName: string;
  rating: number;
}

// The API takes the user from the token, not from the employee id in the path.
async function competences(page: Requester): Promise<Competence[]> {
  const response = await page.request.get("/api/competences/me");
  expect(response.status(), "read the profile").toBe(200);
  const profile: { competences: Competence[] } = await response.json();
  return profile.competences.sort((a, b) => a.id.localeCompare(b.id));
}

// Every competence that no test created.
async function otherCompetences(page: Requester) {
  const testSkills = Object.values(testCompetenceSkills);
  return (await competences(page)).filter(
    (c) => !testSkills.includes(c.skillName) && !c.skillName.startsWith(addedSkillPrefix),
  );
}

async function removeCompetence(page: Requester, skill: string) {
  for (const found of (await competences(page)).filter((c) => c.skillName === skill)) {
    const deleted = await page.request.delete(`/api/competences/me/${found.id}`);
    expect(deleted.status(), `delete the ${skill} competence`).toBe(204);
  }
}

interface Subscription {
  id: string;
  conditions: { skillName: string; minRating: number }[];
}

const hasSkill = (subscription: Subscription, skill: string) =>
  subscription.conditions.some((c) => c.skillName === skill);

async function subscriptions(page: Requester): Promise<Subscription[]> {
  const response = await page.request.get("/api/subscriptions");
  expect(response.status(), "list the subscriptions").toBe(200);
  const found: Subscription[] = await response.json();
  return found.sort((a, b) => a.id.localeCompare(b.id));
}

// Every subscription that no test created.
async function otherSubscriptions(page: Requester) {
  const testSkills = Object.values(testSubscriptionSkills);
  return (await subscriptions(page)).filter((s) => !testSkills.some((skill) => hasSkill(s, skill)));
}

async function removeSubscriptions(page: Requester, skill: string) {
  for (const found of (await subscriptions(page)).filter((s) => hasSkill(s, skill))) {
    const deleted = await page.request.delete(`/api/subscriptions/${found.id}`);
    expect(deleted.status(), `delete the ${skill} subscription`).toBe(204);
  }
}

test("rejects oversized JSON even when the excess is whitespace", async ({ page }) => {
  const response = await page.request.post("/api/competences/me", {
    headers: { "Content-Type": "application/json" },
    data: JSON.stringify([{ skillId: "55555555-5555-4555-8555-555555555551", rating: 3 }]).padEnd(100001),
  });
  expect(response.status()).toBe(400);
});

test("home page offers sign-in with Keycloak", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("main").getByRole("button", { name: signInButton })).toBeVisible();
});

// The server reads the choice from a cookie, so it is in the very first HTML
test("the chosen language survives a reload", async ({ page }) => {
  await page.goto("/");
  // Enabled once the page is interactive, so the click is not lost
  await expect(page.getByRole("button", { name: signInButton }).first()).toBeEnabled();
  await page.getByRole("button", { name: changeLanguage }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const served = await (await page.request.get("/")).text();
  expect(served).toMatch(/<html[^>]* lang="en"/);
  expect(served).toContain("Sign in");
});

test("a user can sign out, is asked to sign in again, and gets access back", async ({ page }) => {
  await signIn(page, "liisa");
  expect((await page.request.get("/api/competences/me")).status(), "signed in").toBe(200);

  await page.getByRole("button", { name: userMenu }).click();
  await page.getByRole("button", { name: signOut }).click();

  // Keycloak sends the browser back to the home page, signed out
  await expect(page.getByRole("button", { name: signInButton }).first()).toBeVisible({
    timeout: 30_000,
  });
  const afterSignOut = await page.request.get("/api/competences/me");
  expect(afterSignOut.status(), "signed out API").toBe(401);
  expect(afterSignOut.headers()["content-type"]).toContain("application/problem+json");
  // The 401 both UIs' backends answer (ui/auth-problems.json)
  expect(await afterSignOut.json()).toEqual({
    type: "https://problems.osaan.fi/unauthorized",
    title: "Unauthorized",
    status: 401,
    detail: "Authentication required",
  });

  // A protected page asks for credentials, as Keycloak's session ended too
  await waitForSignInSlot();
  await page.goto("/competences");
  await expect(page.locator("input#username")).toBeVisible({ timeout: 30_000 });

  await page.locator("input#username").fill("liisa");
  await page.locator("input#password").fill("liisa");
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(/\/competences/, { timeout: 30_000 });
  expect((await page.request.get("/api/competences/me")).status(), "signed in again").toBe(200);
});

// What the server sends, before the session is read: no sign-in offer flashes past
test.describe("signed in as mikko, without scripts", () => {
  test.use({ storageState: authFile("mikko"), javaScriptEnabled: false });

  test("home offers no sign-in while the session is unread", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: /^(home|etusivu)$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: signInButton })).toHaveCount(0);
  });
});

// The tests below reuse the sessions that osaan-ui.setup.ts signed in.
test.describe("signed in as mikko", () => {
  test.use({ storageState: authFile("mikko") });

  test("home shows what is new and the watches instead of the sign-in offer", async ({ page }) => {
    await page.goto("/");
    const main = page.getByRole("main");

    await expect(main.getByRole("heading", { level: 1, name: /^(hi|hei), mikko!$/i })).toBeVisible();
    await expect(main.getByRole("link", { name: /^(manage your skills|hallitse osaamisiasi)$/i })).toHaveAttribute("href", "/competences");
    // Seeded ratings of colleagues, through the service and the BFF
    await expect(main.getByRole("listitem").filter({ hasText: /( updated |päivitti osaamisen)/i }).first()).toBeVisible();
    await expect(main.getByRole("heading", { name: /^(your subscriptions|tilauksesi)$/i })).toBeVisible();
    await expect(main.getByRole("button", { name: signInButton })).toHaveCount(0);
  });

  // Each invitation is shown by answering that there is nothing: the seeded users have both
  test("each invitation on home leads to where the thing is created", async ({ page }) => {
    await page.route("**/api/competences/me", (route) => route.fulfill({ json: { employee: null, competences: [] } }));
    await page.route("**/api/projects", (route) => route.fulfill({ json: [] }));
    const main = page.getByRole("main");

    await page.goto("/");
    await main.getByRole("link", { name: /^(create your competence profile|luo osaamisprofiili)$/i }).click();
    await expect(page).toHaveURL(/\/competences$/);
    await expect(page.getByRole("heading", { level: 1, name: /^(my skills|osaamiseni)$/i })).toBeVisible();

    await page.goto("/");
    await main.getByRole("link", { name: /^(create project|luo projekti)$/i }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(main.getByRole("button", { name: /^(create project|luo projekti)$/i })).toBeVisible();
  });

  test("home runs no animation under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    // A subscription with a match, so that the last section has its flowers
    const condition = { skillId: "a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5", skillName: "java", minRating: 4 };
    await page.route("**/api/subscriptions", (route) => route.fulfill({ json: [{
      id: "00000000-0000-0000-0000-000000000009", userId: "u", email: "u@example.com", conditions: [condition], createdAt: "2026-01-01T00:00:00Z",
    }] }));
    await page.route("**/api/employees/search**", (route) => route.fulfill({ json: [{
      id: "00000000-0000-0000-0000-000000000002", firstName: "Jari", lastName: "Mäkinen", skills: [],
    }] }));
    const expectStill = async () => {
      // The computed styles too: a short animation may have ended already
      const animated = await page.evaluate(() =>
        [...document.querySelectorAll("*")].filter((element) => getComputedStyle(element).animationName !== "none").length,
      );
      expect(animated).toBe(0);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    };

    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name: "Jari Mäkinen" }).last().scrollIntoViewIfNeeded();
    await expectStill();

    await page.context().clearCookies();
    await page.goto("/");
    await expect(page.getByRole("main").getByRole("button", { name: signInButton })).toBeEnabled();
    await expectStill();
  });

  test("the session cookie carries no Keycloak token", async ({ page, context }) => {
    await openSignedIn(page);

    // The app's own cookies: Keycloak's, on its own host, are its business
    const cookies = await context.cookies(new URL(page.url()).origin);
    const session = cookies.find((cookie) => cookie.name.endsWith("session_token"));
    expect(session, "a session cookie").toBeDefined();
    expect(session!.httpOnly).toBe(true);
    for (const cookie of cookies) {
      expect(cookie.value, `${cookie.name} is not a JWT`).not.toMatch(/eyJ[\w-]+\.[\w-]+\./);
    }
    const body = await (await page.request.get("/api/auth/get-session")).text();
    expect(body).not.toMatch(/eyJ[\w-]+\.[\w-]+\./);
  });

  test("the user menu shows the signed-in user's name", async ({ page }) => {
    await openSignedIn(page);
    await page.getByRole("button", { name: userMenu }).click();

    await expect(page.getByRole("group", { name: userMenuPanel }).getByText("Mikko Virtanen")).toBeVisible();
  });

  // One test stands for both modals (the Modal and this sheet): globals.css locks the page by `dialog:modal`.
  test("an open phone menu keeps the page behind it from scrolling", async ({ page }) => {
    await openSignedIn(page);
    await page.setViewportSize({ width: 375, height: 667 });
    const scrollY = () => page.evaluate(() => window.scrollY);
    // Resolves when the page scrolls, or false after the wait: a lock has no event to wait for.
    const scrolls = () =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            addEventListener("scroll", () => resolve(true), { once: true });
            setTimeout(() => resolve(false), 750);
          })
      );

    // The same wheel moves the page while no modal is open, which shows the page is tall and the wheel works here
    await page.mouse.move(187, 60);
    const moved = scrolls();
    await page.mouse.wheel(0, 400);
    expect(await moved, "the wheel scrolls the page with no modal open").toBe(true);
    await expect.poll(scrollY).toBeGreaterThan(0);

    await page.getByRole("button", { name: phoneMenu }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    // WebKit applies the lock to its scrolling a frame after the menu is shown
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const before = await scrollY();
    const movedBehind = scrolls();
    await page.mouse.wheel(0, 400);

    expect(await movedBehind, "the page scrolled behind the open menu").toBe(false);
    expect(await scrollY()).toBe(before);
  });

  test("the profile is reached from the user menu and shows the name, email, roles and competences", async ({ page }) => {
    await openSignedIn(page);
    await page.getByRole("button", { name: userMenu }).click();
    await page.getByRole("group", { name: userMenuPanel }).getByRole("link", { name: /^(profile|profiili)$/i }).click();

    const main = page.getByRole("main");
    await expect(page).toHaveURL(/\/profile$/);
    await expect(main.getByRole("heading", { level: 1, name: "Mikko Virtanen" })).toBeVisible();
    await expect(main.getByText("mikko.virtanen@example.com")).toBeVisible();
    const roles = main.getByRole("region", { name: /^(your roles|roolisi)$/i });
    await expect(roles.getByText(/^(manager|esimies)$/i)).toBeVisible();
    await expect(roles.getByText(/^(user|käyttäjä)$/i)).toBeVisible();
    await expect(main.getByRole("region", { name: /^(skills|osaamiset)$/i }).getByText(/ux design/i)).toBeVisible();
  });

  test("a manager opens a profile from Find talent in a new tab, and keeps the search and the team", async ({ page }) => {
    await openSignedIn(page);
    await page.goto("/manager");
    await page.getByPlaceholder(addSkill).fill("java");
    await page.getByRole("option", { name: "java", exact: true }).click();
    await page.getByRole("button", { name: rate(4) }).click();
    await page.getByRole("button", { name: searchEmployees }).click();
    const results = page.getByRole("heading", { level: 3 });
    await expect(results.first()).toBeVisible();
    await page.getByRole("button", { name: /^(add to team|lisää tiimiin): Aleksi Järvinen$/i }).click();
    const found = await results.allTextContents();

    const opened = page.context().waitForEvent("page");
    await page.getByRole("link", { name: /^Aleksi Järvinen \((opens in a new tab|avautuu uuteen välilehteen)\)$/ }).click();
    const profile = await opened;
    await expect(profile.getByRole("heading", { level: 1, name: "Aleksi Järvinen" })).toBeVisible();

    await expect(page).toHaveURL(/\/manager$/);
    await expect(results).toHaveText(found);
    await expect(page.getByRole("button", { name: /^(my team|tiimini)/i })).toContainText("1");
  });

  test("a signed-in user can search the skill catalog", async ({ page }) => {
    await openSignedIn(page);
    await expect(page.getByRole("heading", { name: mySkills })).toBeVisible();

    await page.getByPlaceholder(searchSkills).fill("java");

    await expect(skillCard(page, "java")).toBeVisible();
    await expect(skillCard(page, "javascript")).toBeVisible();
    // The search left the rest of the catalog out.
    await expect(page.getByRole("checkbox").filter({ hasNotText: "java" })).toHaveCount(0);
  });

  test.describe("subscriptions", () => {
    const ownSkill = () => testSubscriptionSkills[test.info().project.name];

    test.afterEach(async ({ page }) => {
      await removeSubscriptions(page, ownSkill());
    });

    test("a manager reaches a subscription from home", async ({ page }) => {
      const skill = ownSkill();
      await openSignedIn(page);
      await removeSubscriptions(page, skill);
      const before = await otherSubscriptions(page);
      const found = await (await page.request.get(`/api/skills?query=${skill}`)).json();
      const skillId: string = found.skills.find((s: { name: string }) => s.name === skill).id;
      const created = await page.request.post("/api/subscriptions", { data: { conditions: [{ skillId, minRating: 4 }] } });
      expect(created.status(), "subscribe").toBe(201);
      const { id } = await created.json();

      await page.goto("/");
      await page.getByRole("main").getByRole("link", { name: new RegExp(`(open the search|avaa haku).*, ${skill} `, "i") }).click();

      await expect(page).toHaveURL(new RegExp(`/manager\\?subscription=${id}$`));
      await expect(page.getByRole("list", { name: /^(conditions|hakuehdot)$/i })).toContainText(skill);
      await expect(page.getByText(subscribedSearch)).toBeVisible();

      await removeSubscriptions(page, skill);
      expect(await otherSubscriptions(page), "the other subscriptions").toEqual(before);
    });

    test("a manager subscribes to a search from Find talent, and it survives a reload", async ({ page }) => {
      const skill = ownSkill();
      await openSignedIn(page);
      await removeSubscriptions(page, skill);
      const before = await otherSubscriptions(page);

      await page.goto("/manager");
      // Nobody has the skill: a subscription needs no matches, and no search
      await page.getByPlaceholder(addSkillCondition).fill(skill);
      await page.getByRole("option", { name: skill }).click();
      await page.getByRole("button", { name: rate(4) }).click();
      await page.getByRole("button", { name: subscribeSearch }).click();
      await expect(page.getByRole("status").filter({ hasText: subscriptionAdded })).toBeVisible();
      const subscriptionList = page.getByRole("list", { name: yourSubscriptions });
      const row = subscriptionList.getByRole("button", { name: new RegExp(`^${skill}`) });
      await expect(row).toBeVisible();

      await page.reload();
      await expect(row).toContainText(/advanced or higher|edistynyt tai parempi/i);
      await row.click();
      await expect(page.getByRole("list", { name: /^(conditions|hakuehdot)$/i })).toContainText(skill);
      await expect(page.getByText(subscribedSearch)).toBeVisible();
      await expect(page.getByText(nobodyFound)).toBeVisible();

      await subscriptionList.getByRole("button", { name: new RegExp(`${removeSubscription.source}: ${skill}`, "i") }).click();
      await expect(row).toHaveCount(0);
      await removeSubscriptions(page, skill);
      expect(await otherSubscriptions(page), "the other subscriptions").toEqual(before);
    });
  });

  test("a manager finds employees by skill and minimum rating", async ({ page }) => {
    await openSignedIn(page);
    await page.getByRole("banner").getByRole("link", { name: findTalent }).click();
    await expect(page).toHaveURL(/\/manager$/);

    await page.getByPlaceholder(addSkill).fill("java");
    await page.getByRole("option", { name: "java", exact: true }).click();
    await page.getByRole("button", { name: rate(4) }).click();
    await page.getByRole("button", { name: searchEmployees }).click();

    // The seeded profiles with java rated 4 or 5, the best first and equal levels by surname.
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([
      /^Aleksi Järvinen /,
      /^Emilia Salonen /,
      /^Petri Leinonen /,
      /^Jari Mäkinen /,
    ]);
    // And those below it: java 3, 2 and 1.
    for (const name of ["Anna Korhonen", "Timo Heikkinen", "Liisa Laine"]) {
      await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
    }
  });

  test("a manager finds who has several skills, the best sum of ratings first", async ({ page }) => {
    await openSignedIn(page);
    await page.getByRole("banner").getByRole("link", { name: findTalent }).click();

    await page.getByPlaceholder(addSkill).fill("docker");
    await page.getByRole("option", { name: "docker", exact: true }).click();
    await page.getByRole("button", { name: rate(4) }).click();
    await page.getByPlaceholder(addSkill).fill("kubernetes");
    await page.getByRole("option", { name: "kubernetes", exact: true }).click();
    await page.getByRole("button", { name: searchEmployees }).click();

    // docker 4 and kubernetes 3 together: Timo's 5 and 5 beat Aleksi's 5 and 4, the two with 4 and 3
    // go by surname, and Emilia, who has docker 4 but no kubernetes, is left out.
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([
      /^Timo Heikkinen /,
      /^Aleksi Järvinen /,
      /^Petri Leinonen /,
      /^Jari Mäkinen /,
    ]);
  });
});

test.describe("signed in as petri", () => {
  test.use({ storageState: authFile("petri") });

  test("a plain user sees a 404 for Find talent", async ({ page }) => {
    const response = await page.goto("/manager");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: /^(page not found|sivua ei löydy)$/i })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: /^(to the home page|etusivulle)$/i })).toHaveAttribute("href", "/");
  });

  test("a colleague's profile opens from their name on the home page, with no roles", async ({ page }) => {
    await page.goto("/");
    const updates = page.getByRole("main").getByRole("region", { name: /(latest updates|viimeisimmät päivitykset)$/i });
    const names = updates.getByRole("listitem").getByRole("link").filter({ hasNotText: "Petri Leinonen" });
    const name = (await names.first().textContent())!;

    const answered = page.waitForResponse((response) => /\/api\/competences\/employees\//.test(response.url()));
    await names.first().click();
    const profile = await (await answered).json();
    // Roles are not merely hidden: the browser never receives them
    expect(Object.keys(profile).sort()).toEqual(["competences", "email", "firstName", "lastName"]);

    const main = page.getByRole("main");
    await expect(page).toHaveURL(/\/profile\/[0-9a-f-]{36}$/);
    await expect(main.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await expect(main.getByText(profile.email, { exact: true })).toBeVisible();
    await expect(main.getByRole("region", { name: /^(skills|osaamiset)$/i }).getByRole("listitem")).toHaveCount(profile.competences.length);
    await expect(main.getByRole("region", { name: /^(your roles|roolisi)$/i })).toHaveCount(0);
  });

  test.describe("rating history", () => {
    // en | fi, in the levels' order
    const levels = [/^(beginner|aloittelija)$/i, familiar, /^(proficient|osaava)$/i, advanced, /^(expert|asiantuntija)$/i];
    // Seeded with a history of three rises in java (examples in local runs and dev)
    const aleksi = "e1a2b3c4-d5e6-47f8-a9b0-c1d2e3f4a5b6";
    const skillsCard = (page: Page) => page.getByRole("main").getByRole("region", { name: /^(skills|osaamiset)$/i });
    const historyOf = (page: Page, skill: string) => skillsCard(page).getByRole("button", { name: new RegExp(`^${skill} `) });

    test.describe("as a plain user", () => {
      test.use({ storageState: authFile("petri") });
      let changed: Competence | undefined;

      // Set back the same day, which leaves no change in the history
      test.afterEach(async ({ page }) => {
        if (!changed) return;
        const restored = await page.request.patch(`/api/competences/me/${changed.id}`, { data: { rating: changed.rating } });
        expect(restored.ok(), "set the rating back").toBe(true);
      });

      test("a changed rating shows on the own profile", async ({ page }) => {
        await openSignedIn(page);
        const response = await page.request.get("/api/competences/me/history");
        const histories: { competenceId: string; ratings: { ratedAt: string | null }[] }[] = await response.json();
        const day = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: "Europe/Helsinki" });
        // Last set on an earlier day, or today's change would replace it
        changed = (await otherCompetences(page)).find((competence) => {
          const last = histories.find((h) => h.competenceId === competence.id)?.ratings.at(-1);
          return last && (!last.ratedAt || day(new Date(last.ratedAt)) < day(new Date()));
        });
        expect(changed, "a competence of petri's last rated before today").toBeTruthy();
        const { skillName, rating } = changed!;
        const next = rating === 5 ? 4 : rating + 1;
        const toProfile = async () => {
          await page.getByRole("button", { name: userMenu }).click();
          await page.getByRole("group", { name: userMenuPanel }).getByRole("link", { name: /^(profile|profiili)$/i }).click();
        };
        // Read once before the change, so that an old history is in the cache
        await toProfile();
        await expect(historyOf(page, skillName)).toBeVisible();

        await page.getByRole("navigation").getByRole("link", { name: mySkills }).first().click();
        const row = page
          .getByRole("region", { name: yourCompetences })
          .getByRole("listitem")
          .filter({ has: page.getByText(skillName, { exact: true }) });
        await row.getByRole("button", { name: levels[next - 1] }).click();
        await expect(page.getByText(/(updated to|päivitetty tasoksi)/i)).toBeVisible();
        await toProfile();

        await expect(historyOf(page, skillName)).toHaveAccessibleName(new RegExp(`(Rose|Fell|Nousi|Laski) ${rating} → ${next}`));
        await expect(skillsCard(page).getByText(/(you and managers|näet sinä ja esimiehet)/i)).toBeVisible();
      });

      test("a colleague's profile shows no history", async ({ page }) => {
        const asked: string[] = [];
        page.on("request", (request) => {
          if (request.url().includes("/history")) asked.push(request.url());
        });

        await page.goto(`/profile/${aleksi}`);

        await expect(skillsCard(page).getByText("java", { exact: true })).toBeVisible();
        await expect(skillsCard(page).getByRole("button")).toHaveCount(0);
        await expect(page.getByRole("main").getByText(/histor/i)).toHaveCount(0);
        expect(asked).toEqual([]);
      });
    });

    test.describe("as a manager", () => {
      test.use({ storageState: authFile("mikko") });

      test("a seeded change shows on a colleague's profile", async ({ page }) => {
        await page.goto(`/profile/${aleksi}`);

        const java = historyOf(page, "java");
        await expect(java).toHaveAccessibleName(/(Rose|Nousi) 4 → 5/);
        await java.click();
        await expect(page.getByRole("list", { name: /^java: (history|muutoshistoria)$/i }).getByRole("listitem")).toHaveCount(3);
      });
    });
  });

  test("keyboard paging keeps focus on Next", async ({ page }) => {
    await page.route("**/api/skills?**", async (route) => {
      const index = Number(new URL(route.request().url()).searchParams.get("page"));
      await route.fulfill({ json: {
        skills: [{ id: "20000000-0000-4000-8000-000000000001", name: `Skill ${index}`, approved: true, source: "ADMIN" }],
        page: index, first: index === 0, last: index === 2, totalElements: 25, totalPages: 3, size: 12,
      } });
    });
    await openSignedIn(page);
    const next = page.getByRole("button", { name: /^(Next|Seuraava)$/i });
    await next.focus();
    for (const number of [2, 3]) {
      await page.keyboard.press("Enter");
      await expect(page.getByText(new RegExp(`(Page|Sivu) ${number}\\b`, "i"))).toBeVisible();
      await expect(next).toBeFocused();
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect(next).toBeFocused();
  });

  test.describe("competence profile", () => {
    const testSkill = () => {
      const skill = testCompetenceSkills[test.info().project.name];
      expect(skill, "a test skill for this browser project").toBeTruthy();
      return skill;
    };

    test.afterEach(async ({ page }) => {
      await removeCompetence(page, testSkill());
    });

    test("a saved competence and its new rating survive a reload", async ({ page }) => {
      const skill = testSkill();
      await openSignedIn(page);
      await removeCompetence(page, skill);
      const before = await otherCompetences(page);
      expect(before.map((c) => c.skillName), "the seeded profile").toContain("java");

      await page.getByPlaceholder(searchSkills).fill(skill);
      const card = skillCard(page, skill);
      await card.click();
      await card.getByRole("button", { name: rate(2) }).click();
      await page.getByRole("button", { name: saveProfile }).click();
      await page.getByRole("dialog").getByRole("button", { name: saveProfile }).click();
      await expect(page.getByText(profileSaved)).toBeVisible();

      await page.reload();
      const row = page
        .getByRole("region", { name: yourCompetences })
        .getByRole("listitem")
        .filter({ has: page.getByText(skill, { exact: true }) });
      await expect(row.getByText(familiar)).toBeVisible();

      await row.getByRole("button", { name: advanced }).click();
      await expect(page.getByText(ratingUpdated)).toBeVisible();

      // A rating dot under the pointer previews its rating, saved or not.
      await page.mouse.move(0, 0);
      await page.reload();
      await expect(row.getByText(advanced)).toBeVisible();
      expect(await competences(page)).toContainEqual(
        expect.objectContaining({ skillName: skill, rating: 4 })
      );

      await removeCompetence(page, skill);
      expect((await competences(page)).map((c) => c.skillName)).not.toContain(skill);
      expect(await otherCompetences(page), "the rest of the profile").toEqual(before);
    });

    test("a skill the catalogue lacks is added, rated, saved and marked as waiting", async ({ page, browserName }) => {
      // petri may have 20 waiting at a time, and only the admin suite removes them
      test.skip(browserName !== "chromium", "adds to the shared catalogue in Chromium only");
      const name = `${addedSkillPrefix}${Date.now()}`;
      await openSignedIn(page);

      try {
        await page.getByPlaceholder(searchSkills).fill(name);
        await page.getByRole("button", { name: new RegExp(`^(add|lisää) “${name}”$`, "i") }).click();
        const card = skillCard(page, name);
        await expect(card.getByRole("checkbox")).toBeChecked();
        await expect(card.getByText(waiting)).toBeVisible();
        await card.getByRole("button", { name: rate(2) }).click();
        await page.getByRole("button", { name: saveProfile }).click();
        await page.getByRole("dialog").getByRole("button", { name: saveProfile }).click();
        await expect(page.getByText(profileSaved)).toBeVisible();

        await page.reload();
        const row = page
          .getByRole("region", { name: yourCompetences })
          .getByRole("listitem")
          .filter({ has: page.getByText(name, { exact: true }) });
        await expect(row.getByText(familiar)).toBeVisible();
        await expect(row.getByText(waiting)).toBeVisible();
      } finally {
        await removeCompetence(page, name);
      }
    });

    // Chromium stops honouring a cancelled Escape after a few presses; only `closedby="none"` holds the dialog.
    test("the save dialog stays open on repeated Escape while the save is pending", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "closedby is claimed in Chromium only");
      const skill = testSkill();
      await openSignedIn(page);
      await removeCompetence(page, skill);

      // The save is held at the browser, so nothing is written
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let saveStarted!: () => void;
      const started = new Promise<void>((resolve) => (saveStarted = resolve));
      await page.route("**/api/competences/me", async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        saveStarted();
        await released;
        await route.fulfill({ status: 201, contentType: "application/json", body: "[]" });
      });

      await page.getByPlaceholder(searchSkills).fill(skill);
      const card = skillCard(page, skill);
      await card.click();
      await card.getByRole("button", { name: rate(2) }).click();
      await page.getByRole("button", { name: saveProfile }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: saveProfile }).click();
      await started;

      // Read at once, the flag and the page: React removes a dialog it closes, and `open` stays true on it
      const handle = await dialog.elementHandle();
      for (const press of [1, 2, 3]) {
        await page.keyboard.press("Escape");
        expect(
          await handle!.evaluate((d) => d.isConnected && (d as HTMLDialogElement).open),
          `open after Escape #${press}`,
        ).toBe(true);
      }

      release();
      await expect(page.getByText(profileSaved)).toBeVisible();
      await expect(dialog).toBeHidden();
    });
  });
});

const matchSubject = "Petri Leinonen now meets your subscription";

test("a rating that newly meets a subscription's minimum mails its subscriber once, and never its owner", async ({
  playwright,
}) => {
  const skill = testCompetenceSkills[test.info().project.name];
  const baseURL = process.env.BASE_URL ?? "https://osaan.dev.test";
  const signedIn = (user: string) =>
    playwright.request.newContext({ baseURL, ignoreHTTPSErrors: true, storageState: authFile(user) });
  const petri = await signedIn("petri");
  const mikko = await signedIn("mikko");
  const mail = await mailClient(playwright);
  let historical: string | undefined;
  const clean = async () => {
    await deleteMail(mail, ...(historical ? [historical] : []));
    await removeCompetence({ request: petri }, skill);
    await removeCompetence({ request: mikko }, skill);
    for (const found of (await subscriptions({ request: mikko })).filter((s) => hasSkill(s, skill))) {
      await mikko.delete(`/api/subscriptions/${found.id}`);
    }
  };

  try {
    await clean();
    const skills = await (await petri.get(`/api/skills?query=${skill}`)).json();
    const skillId: string = skills.skills.find((s: { name: string }) => s.name === skill).id;
    const rated = (rating: number) => ({ data: [{ skillId, rating }] });
    historical = await sendHistoricalMail(mail, managerMail, matchSubject, `Historical mail about ${skill}`);
    const known = new Set((await mailsTo(mail, managerMail, skill)).map((message) => message.ID));
    const newMails = () => newMailsTo(mail, known, managerMail, skill);

    // Mikko wants a petri-level skill: advanced or higher
    const subscribed = await mikko.post("/api/subscriptions", {
      data: { conditions: [{ skillId, minRating: 4 }] },
    });
    expect(subscribed.status(), "subscribe").toBe(201);

    // New competence, below his minimum
    expect((await petri.post("/api/competences/me", rated(2))).status()).toBe(201);
    // Raised across it: the one mail
    const [competence] = (await competences({ request: petri })).filter((c) => c.skillName === skill);
    const raised = await petri.patch(`/api/competences/me/${competence.id}`, { data: { rating: 4 } });
    expect(raised.status(), "raise the rating").toBe(200);
    await expect.poll(async () => (await newMails()).length, { message: "the mail to mikko" }).toBe(1);
    const [delivered] = await newMails();
    expect(delivered.Subject).toBe(matchSubject);
    expect(delivered.To.map((to) => to.Address)).toEqual([managerMail]);

    // Saved again unchanged, and his own competence meeting his own minimum: no mail
    expect((await petri.post("/api/competences/me", rated(4))).status()).toBe(201);
    expect((await mikko.post("/api/competences/me", rated(5))).status()).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    expect((await newMails()).map((message) => message.ID), "no mail but the one").toEqual([delivered.ID]);
  } finally {
    await clean();
    await Promise.all([petri.dispose(), mikko.dispose(), mail.dispose()]);
  }
});

// Two skills no profile has, so that the subscription is met by this test's own ratings alone
const subscribedSkillPairs: Record<string, [string, string]> = {
  chromium: ["swift", "svelte"],
  firefox: ["angular", "php"],
  webkit: ["nginx", "mysql"],
};

test.describe("a subscription of several conditions", () => {
  test.use({ storageState: authFile("mikko") });

  test("a manager subscribes to a search by two skills and is mailed once, with both conditions, when one request meets them", async ({
    page,
    playwright,
  }) => {
    const [first, second] = subscribedSkillPairs[test.info().project.name];
    const baseURL = process.env.BASE_URL ?? "https://osaan.dev.test";
    const petri = await playwright.request.newContext({ baseURL, ignoreHTTPSErrors: true, storageState: authFile("petri") });
    const mail = await mailClient(playwright);
    let historical: string | undefined;
    const clean = async () => {
      await deleteMail(mail, ...(historical ? [historical] : []));
      await removeCompetence({ request: petri }, first);
      await removeCompetence({ request: petri }, second);
      await removeSubscriptions(page, first);
      await removeSubscriptions(page, second);
    };

    try {
      await openSignedIn(page);
      await clean();
      const skillId = async (skill: string): Promise<string> => {
        const found = await (await petri.get(`/api/skills?query=${skill}`)).json();
        return found.skills.find((s: { name: string }) => s.name === skill).id;
      };
      historical = await sendHistoricalMail(
        mail,
        managerMail,
        matchSubject,
        `Historical mail about ${first} and ${second}`
      );
      const known = new Set((await mailsTo(mail, managerMail, first, second)).map((message) => message.ID));
      const newMails = () => newMailsTo(mail, known, managerMail, first, second);

      await page.goto("/manager");
      await page.getByPlaceholder(addSkillCondition).fill(first);
      await page.getByRole("option", { name: first, exact: true }).click();
      await page.getByRole("button", { name: rate(4) }).click();
      await page.getByPlaceholder(addSkillCondition).fill(second);
      await page.getByRole("option", { name: second, exact: true }).click();
      await page.getByRole("button", { name: subscribeSearch }).click();
      const added = page.getByRole("status").filter({ hasText: subscriptionAdded });
      await expect(added).toContainText(`${first} 4+`);
      await expect(added).toContainText(`${second} 3+`);

      // One request rates both: the one mail, whichever of the two events the matcher handles first
      const rated = await petri.post("/api/competences/me", {
        data: [
          { skillId: await skillId(first), rating: 4 },
          { skillId: await skillId(second), rating: 3 },
        ],
      });
      expect(rated.status(), "rate both skills").toBe(201);
      await expect.poll(async () => (await newMails()).length, { message: "the mail to mikko" }).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      const mails = await newMails();
      expect(mails, "no mail but the one").toHaveLength(1);
      expect(mails[0].Subject).toBe(matchSubject);
      expect(mails[0].To.map((to) => to.Address)).toEqual([managerMail]);

      const text: { Text: string } = await (await mail.get(`/api/v1/message/${mails[0].ID}`)).json();
      expect(text.Text).toContain(`${first}, at least 4: rated 4`);
      expect(text.Text).toContain(`${second}, at least 3: rated 3`);
    } finally {
      await clean();
      await Promise.all([petri.dispose(), mail.dispose()]);
    }
  });
});
