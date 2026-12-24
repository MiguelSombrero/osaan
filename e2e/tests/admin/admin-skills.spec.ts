import { test, expect } from "../support/test";
import { logout, removeTestSkills, signIn, testSkillPrefix, userMenu } from "../support/admin";

// The admin UI starts in Finnish and can be switched to English, so every text
// match accepts both.
const searchField = /^(search or add a skill|hae tai lisää osaaminen)$/i;
const add = /^(add|lisää)$/i;
// A row's button and the confirmation both name the skill: "Poista Java", "Poista “Java”"
const remove = /^(delete|poista) /i;
const cancel = /^(cancel|peruuta)$/i;
const skills = /^(skills|osaamiset)$/i;
const pageNotFound = /^(page not found|sivua ei löytynyt)$/i;
const noMatch = /^(no matching skills|ei vastaavia osaamisia)$/i;

test.describe("as an admin", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, "anna");
    await removeTestSkills(page);
  });

  test.afterEach(async ({ page }) => {
    await removeTestSkills(page);
  });

  test("the chosen language survives a reload", async ({ page }) => {
    await page.getByRole("button", { name: userMenu }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await expect(page.getByRole("link", { name: "Skills", exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: "Skills", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    // MUI's own texts follow the choice
    await expect(page.getByText("Rows per page")).toBeVisible();
  });

  test("a skill can be created, found with the search and deleted", async ({ page }) => {
    const name = `${testSkillPrefix}${Date.now()}`;
    await page.goto("/skills");
    await expect(page.getByRole("link", { name: skills })).toBeVisible();
    await expect(page.getByRole("heading", { name: skills })).toBeVisible();
    const field = page.getByRole("textbox", { name: searchField });

    await field.fill(name);
    await page.getByRole("button", { name: add }).click();
    // The form empties only once the skill is created, and the status area says so.
    await expect(field).toHaveValue("");
    await expect(page.getByRole("status").filter({ hasText: name })).toHaveText(/(was added|lisättiin)/i);

    // The form's field is the search too.
    await field.fill(name);
    const row = page.getByRole("row").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    // The header and the match: the search left every other skill out.
    await expect(page.getByRole("row")).toHaveCount(2);

    // The trash icon asks first: cancelling keeps the skill, confirming deletes it.
    await row.getByRole("button", { name: remove }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(name);
    await dialog.getByRole("button", { name: cancel }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveCount(1);

    await row.getByRole("button", { name: remove }).click();
    await dialog.getByRole("button", { name: remove }).click();
    await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: name })).toHaveText(/(removed from every profile|poistettiin kaikilta profiileilta)/i);

    // Gone from the service, not only from this page's cache.
    await page.reload();
    await expect(field).toHaveValue(name);
    await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
  });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await signIn(page, "anna");
    await removeTestSkills(page);
  });

  test.afterEach(async ({ page }) => {
    await removeTestSkills(page);
  });

  test("nothing runs an animation or a transition while a skill is deleted", async ({ page }) => {
    const name = `${testSkillPrefix}${Date.now()}`;
    const created = await page.request.post("/api/v1/admin/skills", { data: { name } });
    expect(created.status(), "create the skill").toBe(201);

    // Looks at every frame from the page's start: the loading spinner, the dialog opening
    // and closing, the row leaving.
    await page.addInitScript(() => {
      const running: string[] = [];
      (window as unknown as { runningAnimations: string[] }).runningAnimations = running;
      const look = () => {
        for (const animation of document.getAnimations()) {
          if (animation.playState === "running" || animation.pending) {
            const target = (animation.effect as KeyframeEffect | null)?.target as Element | null;
            running.push(`${animation.constructor.name} on ${target?.tagName}.${target?.className}`);
          }
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto("/skills");
    await page.getByRole("textbox", { name: searchField }).fill(name);
    const row = page.getByRole("row").filter({ hasText: name });

    await row.getByRole("button", { name: remove }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(name);
    await dialog.getByRole("button", { name: remove }).click();
    await expect(page.getByRole("cell", { name: noMatch })).toBeVisible();
    await expect(dialog).toHaveCount(0);

    expect(await page.evaluate(() => (window as unknown as { runningAnimations: string[] }).runningAnimations)).toEqual([]);
  });
});

test("a user without the admin role sees the 404 page", async ({ page }) => {
  await signIn(page, "liisa");

  await expect(page.getByRole("heading", { name: pageNotFound })).toBeVisible();
  // Sign-out is all it offers: nothing of the admin UI shows, and no page of it is a route for this user
  await expect(page.getByRole("link", { name: logout })).toBeVisible();
  await expect(page.getByRole("link", { name: /osaami|skills|ylläpi|admin/i })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: searchField })).toHaveCount(0);
  await page.goto("/skills");
  await expect(page.getByRole("heading", { name: pageNotFound })).toBeVisible();

  // The backend answers 404 too, so the 404 page is not only the SPA's doing
  const response = await page.request.get("/api/v1/skills");
  expect(response.status()).toBe(404);
});
