import { test, expect, type APIRequestContext, type Page } from "../support/test";
import { removeTestSkills, signIn, testSkillPrefix, userMenu } from "../support/admin";
import { expectNoViolations } from "../support/a11y";
import { canSuggestSkills, suggestingNeedsPreview, suggestSkill } from "../support/suggest";

// The accessibility gate: WCAG 2.2 AA on every page of the admin UI. A new page or state is added
// to `scenes`. No axe rule is turned off and no element excluded without the PO's approval.
const noMatch = /^(no matching skills|ei vastaavia osaamisia)$/i;
const searchField = /^(search or add a skill|hae tai lisää osaaminen)$/i;
const add = /^(add|lisää)$/i;
const remove = /^(delete|poista) /i;
const pageNotFound = /^(page not found|sivua ei löytynyt)$/i;
const signInFailed = /^(sign-in failed|kirjautuminen epäonnistui)$/i;
const sessionCheckFailed = /^(could not check your sign-in|kirjautumista ei voitu tarkistaa)$/i;
const signInLink = /^(login|kirjaudu sisään)$/i;
const backToSkills = /^(back to skills|takaisin osaamisiin)$/i;
const signOutLink = /^(logout|kirjaudu ulos)$/i;
const nameRequired = /(skill name is required|osaamisen nimi on pakollinen)/i;
const added = /(was added|lisättiin)/i;
const deleted = /(removed from every profile|poistettiin kaikilta profiileilta)/i;
const skillExists = /(skill already exists|osaaminen on jo olemassa)/i;

const openNavigation = /^(open menu|avaa valikko)$/i;

type User = "anna" | "liisa" | null;

interface Scene {
  name: string;
  user: User;
  /** Opens the state and waits until it is shown, so that no spinner is scanned in its place */
  open: (page: Page, request: APIRequestContext) => Promise<void>;
  /** `open` adds a skill as a user, which only a preview allows */
  suggests?: boolean;
  /** Removes what `open` created, so that the shared database is as it was */
  cleanup?: boolean;
  /** The widths it is scanned at, the first one also where it is opened. Both design widths unless the state exists at one */
  widths?: number[];
}

// The table has its rows and no request is still running behind them
async function openSkills(page: Page) {
  await page.goto("/skills");
  await expect(page.getByRole("button", { name: remove }).first()).toBeVisible();
  await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false");
}

// The suggested skills with one added just now, which is the newest and so on the last page of fifty
async function openSuggested(page: Page, request: APIRequestContext) {
  const name = `${testSkillPrefix}${Date.now()}`;
  await suggestSkill(request, name);
  await page.goto("/suggested-skills?size=50");
  await expect(page.getByRole("listitem", { name })).toBeVisible();
  return name;
}

const scenes: Scene[] = [
  { name: "skills", user: "anna", open: openSkills },
  {
    name: "suggested skills",
    user: "anna",
    suggests: true,
    cleanup: true,
    open: async (page, request) => {
      await openSuggested(page, request);
    },
  },
  {
    name: "suggested skills, the name edited",
    user: "anna",
    suggests: true,
    cleanup: true,
    open: async (page, request) => {
      const name = await openSuggested(page, request);
      await page.getByRole("button", { name: new RegExp(`^(edit|muokkaa) ${name}$`, "i") }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "suggested skills, a taken name",
    user: "anna",
    suggests: true,
    cleanup: true,
    open: async (page, request) => {
      const name = await openSuggested(page, request);
      await page.getByRole("button", { name: new RegExp(`^(edit|muokkaa) ${name}$`, "i") }).click();
      await page.getByRole("dialog").getByRole("textbox").fill("java");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: /java/ })).toBeVisible();
    },
  },
  {
    name: "suggested skills, rejection asked",
    user: "anna",
    suggests: true,
    cleanup: true,
    open: async (page, request) => {
      const name = await openSuggested(page, request);
      await page.getByRole("button", { name: new RegExp(`^(reject|hylkää) ${name}$`, "i") }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "skills, a search without a match",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("textbox", { name: searchField }).fill("no-such-skill-anywhere");
      await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
      await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false");
    },
  },
  {
    name: "skills, delete asked",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("button", { name: remove }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "skills, a skill that exists is refused",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      const existing = (await page.getByRole("row").nth(1).getByRole("cell").first().textContent())!;
      await page.getByRole("textbox", { name: searchField }).fill(existing);
      await page.getByRole("button", { name: add }).click();
      await expect(page.getByRole("alert").filter({ hasText: skillExists })).toBeVisible();
    },
  },
  {
    name: "skills, an empty name is refused",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("button", { name: add }).click();
      await expect(page.getByRole("alert").filter({ hasText: nameRequired })).toBeVisible();
    },
  },
  {
    name: "skills, a skill was added",
    user: "anna",
    cleanup: true,
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("textbox", { name: searchField }).fill(`${testSkillPrefix}${Date.now()}`);
      await page.getByRole("button", { name: add }).click();
      await expect(page.getByRole("status").filter({ hasText: added })).toBeVisible();
    },
  },
  {
    name: "skills, a skill was deleted",
    user: "anna",
    cleanup: true,
    open: async (page) => {
      const name = `${testSkillPrefix}${Date.now()}`;
      const created = await page.request.post("/api/v1/admin/skills", { data: { name } });
      expect(created.status(), "create the skill").toBe(201);
      await page.goto("/skills");
      await page.getByRole("textbox", { name: searchField }).fill(name);
      // The search is debounced: until it has answered, every skill has its button
      await expect(page.getByRole("button", { name: remove })).toHaveCount(1);
      await page.getByRole("button", { name: remove }).click();
      await page.getByRole("dialog").getByRole("button", { name: remove }).click();
      await expect(page.getByRole("status").filter({ hasText: deleted })).toBeVisible();
      await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false");
    },
  },
  {
    name: "skills, user menu open",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("button", { name: userMenu }).click();
      await expect(page.getByRole("menu")).toBeVisible();
    },
  },
  {
    // Only a narrow screen has the drawer: there the navigation is beside the page
    name: "skills, navigation drawer open",
    user: "anna",
    widths: [375],
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("button", { name: openNavigation }).click();
      await expect(page.getByRole("navigation")).toBeVisible();
    },
  },
  {
    name: "no such page, a user without the role",
    user: "liisa",
    open: async (page) => {
      await expect(page.getByRole("heading", { name: pageNotFound })).toBeVisible();
      await expect(page.getByRole("link", { name: signOutLink })).toBeVisible();
    },
  },
  {
    name: "no such page, an unknown address",
    user: "anna",
    open: async (page) => {
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { name: pageNotFound })).toBeVisible();
      await expect(page.getByRole("link", { name: backToSkills })).toBeVisible();
    },
  },
  {
    name: "sign-in failed",
    user: null,
    open: async (page) => {
      await page.goto("/skills?signin=failed");
      await expect(page.getByRole("heading", { name: signInFailed })).toBeVisible();
      await expect(page.getByRole("link", { name: signInLink })).toBeVisible();
    },
  },
  {
    name: "session check failed",
    user: null,
    open: async (page) => {
      await page.route("**/api/user", (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/problem+json",
          body: JSON.stringify({ type: "about:blank", title: "Internal Server Error", status: 500 }),
        }),
      );
      await page.goto("/skills");
      // The app retries a failed query with a growing delay (about 7 s) before it gives up
      await expect(page.getByRole("heading", { name: sessionCheckFailed })).toBeVisible({ timeout: 20_000 });
    },
  },
];

// One sign-in and one load of the state, resized for each width: the admin backend allows a user
// 120 requests a minute, which a test per width would pass. The page reflows as the screen narrows.
for (const scene of scenes) {
  test(scene.name, async ({ page, request }) => {
    test.skip(!!scene.suggests && !canSuggestSkills, suggestingNeedsPreview);
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (scene.user) await signIn(page, scene.user);
    const widths = scene.widths ?? [1280, 375];
    await page.setViewportSize({ width: widths[0], height: 800 });
    try {
      await scene.open(page, request);

      for (const width of widths) {
        await test.step(`passes the axe scan at ${width} px`, async () => {
          await page.setViewportSize({ width, height: 800 });
          await expectNoViolations(page);
        });
      }

      await test.step("reflows at 320 px", async () => {
        await page.setViewportSize({ width: 320, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      });
    } finally {
      if (scene.cleanup) await removeTestSkills(page);
    }
  });
}
