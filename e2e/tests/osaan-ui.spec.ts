import { test, expect, type Page } from "@playwright/test";
import {
  authFile,
  signIn,
  signInWithKeycloak,
  signOut,
  waitForSignInSlot,
} from "./support/sign-in";

// osaan-ui renders in Finnish or English depending on the saved language,
// so every text match accepts both.
const mySkills = /^(my skills|osaamiseni)$/i;
const searchSkills = /^(search skills…|hae osaamisia…)$/i;
const yourProfile = /^(your profile|osaamisprofiilisi)$/i;
const saveProfile = /^(save profile|tallenna profiili)$/i;
const profileSaved = /^(profile saved|profiili tallennettu)$/i;
const ratingUpdated = /(updated to advanced|päivitetty tasoksi edistynyt)$/i;
const familiar = /^(familiar|tuttu)$/i;
const advanced = /^(advanced|edistynyt)$/i;
const skillComboPlaceholder = /^(type a skill name…|kirjoita osaamisen nimi…)$/i;
const openWatch = /^(open the watch|avaa vahti)$/i;
const advancedOrHigher = /advanced or higher|edistynyt tai korkeampi/i;
const findTalent = /^(find talent|etsi osaajia)$/i;
const searchEmployees = /^(search employees|hae työntekijöitä)$/i;

// A rating dot in a form is named like "4 — Advanced".
const rate = (level: number) => new RegExp(`^${level} — `);

// The write tests share the dev database with the seeded data, so each browser
// project writes only data that is its own to delete, and each run first
// removes what an interrupted one left behind.
//
// Competences: petri's competence in a catalog skill that no seeded profile has.
const testCompetenceSkills: Record<string, string> = {
  chromium: "matlab",
  firefox: "ruby",
  webkit: "scala",
};
// Subscriptions: a skill is free text, so mikko watches one that does not exist.
const testSubscriptionPrefix = "e2e-ui-";

// The session of a user that osaan-ui.setup.ts signed in, opened on its start page
async function openSignedIn(page: Page) {
  await page.goto("/competences");
  await expect(page.getByRole("button", { name: signOut })).toBeVisible();
}

function skillCard(page: Page, skill: string) {
  return page
    .getByRole("checkbox")
    .filter({ has: page.getByText(skill, { exact: true }) });
}

interface Competence {
  id: string;
  skillName: string;
  rating: number;
}

// The signed-in user's profile and subscriptions, read and cleaned up through
// the UI's own API with the session's cookie. The API takes the user from the
// token, not from the employee id in the path.
async function competences(page: Page): Promise<Competence[]> {
  const response = await page.request.get("/api/competences/me");
  expect(response.status(), "read the profile").toBe(200);
  const profile: { competences: Competence[] } = await response.json();
  return profile.competences.sort((a, b) => a.id.localeCompare(b.id));
}

// Every competence that no test created.
async function otherCompetences(page: Page) {
  const testSkills = Object.values(testCompetenceSkills);
  return (await competences(page)).filter((c) => !testSkills.includes(c.skillName));
}

async function removeCompetence(page: Page, skill: string) {
  for (const found of (await competences(page)).filter((c) => c.skillName === skill)) {
    const deleted = await page.request.delete(`/api/competences/me/${found.id}`);
    expect(deleted.status(), `delete the ${skill} competence`).toBe(204);
  }
}

interface Subscription {
  id: string;
  skill: string;
  rating: number;
}

async function subscriptions(page: Page): Promise<Subscription[]> {
  const response = await page.request.get("/api/subscriptions");
  expect(response.status(), "list the subscriptions").toBe(200);
  const found: Subscription[] = await response.json();
  return found.sort((a, b) => a.id.localeCompare(b.id));
}

// Every subscription that no test created.
async function otherSubscriptions(page: Page) {
  return (await subscriptions(page)).filter((s) => !s.skill.startsWith(testSubscriptionPrefix));
}

async function removeSubscriptions(page: Page, prefix: string) {
  for (const found of (await subscriptions(page)).filter((s) => s.skill.startsWith(prefix))) {
    const deleted = await page.request.delete(`/api/subscriptions/${found.id}`);
    expect(deleted.status(), `delete the ${found.skill} subscription`).toBe(204);
  }
}

test("home page offers sign-in with Keycloak", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("button", { name: signInWithKeycloak }).first()
  ).toBeVisible();
});

// Sign-out ends the app's session and Keycloak's, so the next visit asks for
// credentials again; signing in again gives access that works, with tokens the
// server holds and the browser never sees.
test("a user can sign out, is asked to sign in again, and gets access back", async ({ page }) => {
  await signIn(page, "liisa");
  expect((await page.request.get("/api/competences/me")).status(), "signed in").toBe(200);

  await page.getByRole("button", { name: signOut }).click();

  // Keycloak sends the browser back to the home page, signed out
  await expect(page.getByRole("button", { name: signInWithKeycloak }).first()).toBeVisible({
    timeout: 30_000,
  });
  const afterSignOut = await page.request.get("/api/competences/me");
  expect(afterSignOut.status(), "signed out API").toBe(401);
  expect(afterSignOut.headers()["content-type"]).toContain("application/problem+json");
  expect(await afterSignOut.json()).toEqual({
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

// The tests below reuse the sessions that osaan-ui.setup.ts signed in.
test.describe("signed in as mikko", () => {
  test.use({ storageState: authFile("mikko") });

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
    const ownPrefix = () => `${testSubscriptionPrefix}${test.info().project.name}-`;

    test.afterEach(async ({ page }) => {
      await removeSubscriptions(page, ownPrefix());
    });

    test("a created subscription survives a reload", async ({ page }) => {
      const skill = `${ownPrefix()}${Date.now()}`;
      await openSignedIn(page);
      await removeSubscriptions(page, ownPrefix());
      const before = await otherSubscriptions(page);

      await page.goto("/subscriptions");
      await page.getByPlaceholder(skillComboPlaceholder).fill(skill);
      await page.getByRole("button", { name: rate(4) }).click();
      await page.getByRole("button", { name: openWatch }).click();
      const card = page
        .getByRole("article")
        .filter({ has: page.getByRole("heading", { name: skill, exact: true }) });
      await expect(card).toBeVisible();

      await page.reload();
      await expect(card).toContainText(advancedOrHigher);
      await expect(card).toContainText("mikko.virtanen@example.com");

      await removeSubscriptions(page, ownPrefix());
      expect(await otherSubscriptions(page), "the other subscriptions").toEqual(before);
    });
  });

  test("a manager finds employees by skill and minimum rating", async ({ page }) => {
    await openSignedIn(page);
    await page.getByRole("link", { name: findTalent }).click();
    await expect(page).toHaveURL(/\/manager$/);

    await page.getByPlaceholder(searchSkills).fill("java");
    await page.getByRole("button", { name: rate(4) }).click();
    await page.getByRole("button", { name: searchEmployees }).click();

    // The seeded profiles with java rated 4 or 5.
    for (const name of ["Aleksi Järvinen", "Emilia Salonen", "Jari Mäkinen", "Petri Leinonen"]) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }
    // And those below it: java 3, 2 and 1.
    for (const name of ["Anna Korhonen", "Timo Heikkinen", "Liisa Laine"]) {
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
    }
  });
});

test.describe("signed in as petri", () => {
  test.use({ storageState: authFile("petri") });

  for (const route of ["/manager", "/subscriptions"]) {
    test("a plain user sees a 404 for " + route, async ({ page }) => {
      const response = await page.goto(route);

      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();
    });
  }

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
        .getByRole("region", { name: yourProfile })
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
  });
});
