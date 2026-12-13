import { expect, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

// osaan-ui renders in Finnish or English depending on the saved language,
// so every text match accepts both.
export const signInButton = /^(sign in|kirjaudu sisään)$/i;
export const signOut = /^(sign out|kirjaudu ulos)$/i;
// Signed in, the top bar has the user menu and a phone has the menu button of its bottom bar;
// sign-out is inside either. The menu's name is "<initials>, User menu, <name>".
export const userMenu = /, (user menu|käyttäjävalikko), /i;
export const phoneMenu = /^(menu|valikko)$/i;
export const accountMenu = new RegExp(`${userMenu.source}|${phoneMenu.source}`, "i");

// Better Auth allows 3 sign-ins per 10 seconds from one address, and the runner is one address:
// the setup signs each user in once, and every other sign-in waits out this gap.
const SIGN_IN_GAP_MS = 4_000;

// A file, not a variable: each project runs in a worker process of its own.
const lastSignInFile = path.resolve(__dirname, "../../playwright/.auth/last-sign-in");

export async function waitForSignInSlot() {
  const last = fs.existsSync(lastSignInFile) ? Number(fs.readFileSync(lastSignInFile, "utf8")) : 0;
  const wait = last + SIGN_IN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  fs.mkdirSync(path.dirname(lastSignInFile), { recursive: true });
  fs.writeFileSync(lastSignInFile, String(Date.now()));
}

/** Where the setup project keeps a user's signed-in session */
export const authFile = (user: string) =>
  path.resolve(__dirname, "../../playwright/.auth", `${user}.json`);

/** Signs in through Keycloak, as a user would from the home page */
export async function signIn(page: Page, user: string) {
  await page.goto("/");
  await waitForSignInSlot();
  await page.getByRole("button", { name: signInButton }).first().click();

  // Seeded user: the username is also the password.
  const username = page.locator("input#username");
  await expect(username).toBeVisible({ timeout: 30_000 });
  await username.fill(user);
  await page.locator("input#password").fill(user);
  await page.locator("#kc-login").click();

  // By path: Keycloak's own pages are under /realms
  await expect(page).toHaveURL((url) => url.pathname === "/", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: accountMenu })).toBeVisible();
}
