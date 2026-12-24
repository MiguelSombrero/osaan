import { test, expect, type Locator, type Page } from "../support/test";
import { logout, removeTestSkills, signIn, testSkillPrefix, userMenu } from "../support/admin";
import { expectFocusIndicator, tabTo } from "../support/keyboard";
import { canSuggestSkills, suggestingNeedsPreview, suggestSkill } from "../support/suggest";

// Only Tab, Shift+Tab, Enter, Space, Escape and the arrow keys: no mouse. At every element the
// focus lands on, it is in sight and has an indicator.
const skillName = /^(skill name|osaamisen nimi)$/i;
const searchField = /^(search or add a skill|hae tai lisää osaaminen)$/i;
const add = /^(add|lisää)$/i;
const remove = /^(delete|poista) /i;
const cancel = /^(cancel|peruuta)$/i;
const noMatch = /^(no matching skills|ei vastaavia osaamisia)$/i;
const nextPage = /^(next|seuraava)$/i;
const rowsPerPage = /^(rows per page|rivejä sivulla)$/i;

const tab = (page: Page, target: Locator, key: "Tab" | "Shift+Tab" = "Tab") =>
  tabTo(page, target, key, expectFocusIndicator);

test.describe("keyboard only, as anna", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "anna");
    // What an earlier run that failed left behind. Not after the test: it signs out.
    await removeTestSkills(page);
  });

  test("add a skill, find it, sort and page the list, delete it, change the language and sign out", async ({
    page,
  }) => {
    test.slow();
    const name = `${testSkillPrefix}${Date.now()}`;
    const field = page.getByRole("textbox", { name: searchField });
    const row = page.getByRole("row").filter({ hasText: name });
    const found = await page.request.get("/api/v1/skills", { params: { size: 1 } });
    expect((await found.json()).totalElements, "skills enough for a second page of ten").toBeGreaterThan(11);
    await expect(page.getByRole("button", { name: remove }).first()).toBeVisible();

    await tab(page, field);
    await page.keyboard.type(name);
    await tab(page, page.getByRole("button", { name: add }));
    await page.keyboard.press("Enter");
    // The form empties only once the skill is created
    await expect(field).toHaveValue("");

    // The form's field is the search too
    await tab(page, field, "Shift+Tab");
    await page.keyboard.type(name);
    await expect(row).toHaveCount(1);
    await expect(page.getByRole("row")).toHaveCount(2);

    // Sort and page the whole list: ten to a page by the arrow keys, then the next page by Space
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(page.getByRole("row").nth(2)).toBeVisible();
    const firstSkill = () => page.getByRole("row").nth(1).getByRole("cell").first();
    const before = await firstSkill().textContent();
    await tab(page, page.getByRole("button", { name: skillName }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/order=desc/);
    await expect(firstSkill()).not.toHaveText(before!);
    // The page size is a select: the arrow keys change it, and the list follows. On macOS an
    // arrow key only opens a native select, so there the option is typed.
    await tab(page, page.getByRole("combobox", { name: rowsPerPage }));
    if (process.platform === "darwin") await page.keyboard.type("10");
    else await page.keyboard.press("ArrowUp");
    await expect(page).toHaveURL(/size=10/);
    await tab(page, page.getByRole("button", { name: nextPage }));
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(/page=1/);
    await expect(page.getByText(/^(page|sivu) 2 \//i)).toBeVisible();

    // Back to the new skill, and delete it after cancelling once
    await tab(page, field, "Shift+Tab");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(name);
    await expect(row).toHaveCount(1);
    const trash = row.getByRole("button", { name: remove });
    await tab(page, trash);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(name);
    await tab(page, dialog.getByRole("button", { name: cancel }));
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveCount(1);
    // The focus is back where it was, rather than on the page
    await expect(trash).toBeFocused();
    await page.keyboard.press("Enter");
    await tab(page, dialog.getByRole("button", { name: remove }));
    await page.keyboard.press("Space");
    await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
    await expect(dialog).toHaveCount(0);

    // Back at the top of the page: the user menu holds the language and sign-out
    const menuButton = page.getByRole("button", { name: userMenu });
    await tab(page, menuButton, "Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    // The menu opens on the language in use; the arrow keys reach the other
    await expect(page.getByRole("menuitemradio", { name: "Suomi" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expectFocusIndicator(page);
    await expect(page.getByRole("menuitemradio", { name: "English" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("menu")).toHaveCount(0);
    // The focus is back on the button, which Enter opens again on the new language
    await expect(menuButton).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expectFocusIndicator(page);
    await expect(page.getByRole("menuitem", { name: logout })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.locator("input#username")).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("keyboard only, as anna, on suggested skills", () => {
  test.skip(!canSuggestSkills, suggestingNeedsPreview);

  test.afterEach(async ({ page }) => {
    await removeTestSkills(page);
  });

  test("approve one and reject another, the focus landing on the next each time", async ({ page, request }) => {
    test.slow();
    const names = [1, 2, 3].map((n) => `${testSkillPrefix}${Date.now()}-${n}`);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "anna");
    await removeTestSkills(page);
    for (const name of names) await suggestSkill(request, name);
    await page.goto("/suggested-skills?size=50");
    const entry = (name: string) => page.getByRole("listitem", { name });
    const action = (verbs: string, name: string) =>
      page.getByRole("button", { name: new RegExp(`^(${verbs}) ${name}$`, "i") });

    await tab(page, action("approve|hyväksy", names[0]));
    await page.keyboard.press("Enter");
    await expect(entry(names[0])).toHaveCount(0);
    await expect(entry(names[1])).toBeFocused();
    await expectFocusIndicator(page);

    await tab(page, action("reject|hylkää", names[1]));
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await tab(page, dialog.getByRole("button", { name: /^(reject|hylkää) “/i }));
    await page.keyboard.press("Enter");
    await expect(entry(names[1])).toHaveCount(0);
    await expect(entry(names[2])).toBeFocused();
    await expectFocusIndicator(page);
  });
});

test.describe("keyboard only, as liisa", () => {
  test("the 404 page's sign-out link is reached with Tab and signs out with Enter", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "liisa");

    await tab(page, page.getByRole("link", { name: logout }));
    await page.keyboard.press("Enter");

    await expect(page.locator("input#username")).toBeVisible({ timeout: 30_000 });
  });
});
