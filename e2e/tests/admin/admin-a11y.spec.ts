import { test, expect, type Page } from "@playwright/test";
import { signIn, userMenu } from "../support/admin";
import { expectNoViolations } from "../support/a11y";

// The accessibility gate: WCAG 2.2 AA on every page of the admin UI. A new page or state is added
// to `scenes`. No axe rule is turned off and no element excluded without the PO's approval.
const noMatch = /^(no matching skills|ei vastaavia osaamisia)$/i;
const skillName = /^(skill name|osaamisen nimi)$/i;
const add = /^(add|lisää)$/i;
const remove = /^(delete|poista)$/i;
const pageNotFound = /^(page not found|sivua ei löytynyt)$/i;
const signInFailed = /(sign-in failed|kirjautuminen epäonnistui)/i;
const skillExists = /(skill already exists|osaaminen on jo olemassa)/i;

const openNavigation = /^(open menu|avaa valikko)$/i;

type User = "anna" | "liisa" | null;

interface Scene {
  name: string;
  user: User;
  /** Opens the state and waits until it is shown, so that no spinner is scanned in its place */
  open: (page: Page) => Promise<void>;
  /** The widths it is scanned at, the first one also where it is opened. Both design widths unless the state exists at one */
  widths?: number[];
}

// The table has its rows and no request is still running behind them
async function openSkills(page: Page) {
  await page.goto("/skills");
  await expect(page.getByRole("button", { name: remove }).first()).toBeVisible();
  await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false");
}

const scenes: Scene[] = [
  { name: "skills", user: "anna", open: openSkills },
  {
    name: "skills, a search without a match",
    user: "anna",
    open: async (page) => {
      await openSkills(page);
      await page.getByRole("textbox", { name: skillName }).fill("no-such-skill-anywhere");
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
      await page.getByRole("textbox", { name: skillName }).fill(existing);
      await page.getByRole("button", { name: add }).click();
      await expect(page.getByRole("alert").filter({ hasText: skillExists })).toBeVisible();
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
    },
  },
  {
    name: "no such page, an unknown address",
    user: "anna",
    open: async (page) => {
      await page.goto("/no-such-page");
      await expect(page.getByRole("heading", { name: pageNotFound })).toBeVisible();
    },
  },
  {
    name: "sign-in failed",
    user: null,
    open: async (page) => {
      await page.goto("/skills?signin=failed");
      await expect(page.getByRole("alert").filter({ hasText: signInFailed })).toBeVisible();
    },
  },
];

// One sign-in and one load of the state, resized for each width: the admin backend allows a user
// 120 requests a minute, which a test per width would pass. The page reflows as the screen narrows.
for (const scene of scenes) {
  test(scene.name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (scene.user) await signIn(page, scene.user);
    const widths = scene.widths ?? [1280, 375];
    await page.setViewportSize({ width: widths[0], height: 800 });
    await scene.open(page);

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
  });
}
