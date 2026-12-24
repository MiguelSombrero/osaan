import { expect, type Page } from "@playwright/test";

export const logout = /^(logout|kirjaudu ulos)$/i;
// The top bar's menu, named after the signed-in admin: language and sign-out are in it
export const userMenu = /^(user menu|käyttäjävalikko): /i;

// Every skill a test creates starts with this, so that a later run can remove
// what a failed one left in the shared database.
export const testSkillPrefix = "e2e-admin-";
// What osaan-ui's tests add: their user cannot delete it. The name ends in Date.now()
export const addedSkillPrefix = "e2e-add-";
// A younger one may be in use by a test running beside this suite
const addedSkillInUse = 15 * 60_000;

export async function signIn(page: Page, user: string) {
  await page.goto("/skills");
  const username = page.locator("input#username");
  await expect(username).toBeVisible({ timeout: 30_000 });
  // Seeded user: the username is also the password.
  await username.fill(user);
  await page.locator("input#password").fill(user);
  await page.locator("#kc-login").click();

  await expect(page).toHaveURL(/\/skills$/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: userMenu })).toBeVisible();
}

// Through the admin UI's own API, with the signed-in session's cookie.
export async function removeTestSkills(page: Page) {
  await removeSkills(page, testSkillPrefix, () => true);
  await removeSkills(page, addedSkillPrefix, (name) => Date.now() - Number(name.slice(addedSkillPrefix.length)) > addedSkillInUse);
}

async function removeSkills(page: Page, prefix: string, stale: (name: string) => boolean) {
  const response = await page.request.get("/api/v1/skills", { params: { query: prefix, size: 100 } });
  expect(response.status(), "list the test skills").toBe(200);
  const found: { skills: { id: string; name: string }[] } = await response.json();
  for (const skill of found.skills.filter((s) => stale(s.name))) {
    const deleted = await page.request.delete(`/api/v1/admin/skills/${skill.id}`);
    expect(deleted.status(), `delete ${skill.name}`).toBe(204);
  }
}
