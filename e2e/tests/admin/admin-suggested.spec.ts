import { test, expect, type Page } from "../support/test";
import { removeTestSkills, signIn, testSkillPrefix } from "../support/admin";
import { canSuggestSkills, suggestingNeedsPreview, suggestSkill } from "../support/suggest";

const searchField = /^(search or add a skill|hae tai lisää osaaminen)$/i;
const suggested = /^(suggested skills|ehdotetut osaamiset)/i;
const waitingMark = /(awaiting decision|odottaa päätöstä)/i;
const nameField = /^(skill name|osaamisen nimi)$/i;
const noMatch = /^(no matching skills|ei vastaavia osaamisia)$/i;

// The Skills page's row of the skill, after searching for it
async function findOnSkills(page: Page, name: string) {
  await page.goto("/skills");
  await page.getByRole("textbox", { name: searchField }).fill(name);
  await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false");
  return page.getByRole("row").filter({ hasText: name });
}

test.describe("skills a user suggested, as anna", () => {
  test.skip(!canSuggestSkills, suggestingNeedsPreview);

  test.beforeEach(async ({ page }) => {
    await signIn(page, "anna");
    await removeTestSkills(page);
  });

  test.afterEach(async ({ page }) => {
    await removeTestSkills(page);
  });

  test("is marked, renamed and approved, and then listed without the mark", async ({ page, request }) => {
    const name = `${testSkillPrefix}${Date.now()}`;
    const edited = `${name}-ok`;
    await suggestSkill(request, name);

    await expect(await findOnSkills(page, name)).toContainText(waitingMark);

    await page.getByRole("link", { name: suggested }).click();
    // The newest is last: one page of fifty holds whatever else waits
    await page.goto("/suggested-skills?size=50");
    await page.getByRole("button", { name: new RegExp(`^(approve|hyväksy) ${name}$`, "i") }).waitFor();
    await page.getByRole("button", { name: new RegExp(`^(edit|muokkaa) ${name}$`, "i") }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: nameField }).fill(edited);
    await dialog.getByRole("button", { name: /^(approve with this name|hyväksy tällä nimellä)$/i }).click();
    await expect(page.getByRole("status").filter({ hasText: edited })).toBeVisible();
    await expect(page.getByRole("listitem", { name })).toHaveCount(0);

    const row = await findOnSkills(page, edited);
    await expect(row).toHaveCount(1);
    await expect(row).not.toContainText(waitingMark);
  });

  test("is rejected and gone from both pages", async ({ page, request }) => {
    const name = `${testSkillPrefix}${Date.now()}`;
    await suggestSkill(request, name);

    await page.goto("/suggested-skills?size=50");
    await page.getByRole("button", { name: new RegExp(`^(reject|hylkää) ${name}$`, "i") }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(/(all employees|kaikilta työntekijöiltä)/i);
    await dialog.getByRole("button", { name: /^(reject|hylkää) “/i }).click();

    await expect(page.getByRole("status").filter({ hasText: name })).toBeVisible();
    await expect(page.getByRole("listitem", { name })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("listitem", { name })).toHaveCount(0);
    await findOnSkills(page, name);
    await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
  });
});
