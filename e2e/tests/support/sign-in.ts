import { expect, type Page } from "@playwright/test";
import * as path from "path";

// osaan-ui renders in Finnish or English depending on the saved language,
// so every text match accepts both.
export const signInWithKeycloak = /sign in with keycloak|kirjaudu keycloakilla/i;
export const signOut = /^(sign out|kirjaudu ulos)$/i;

// Better Auth allows 3 sign-in requests per 10 seconds from one client
// address, and the runner is one address for every test and browser. The
// suite therefore signs in once per user, in osaan-ui.setup.ts, and the tests
// reuse that session (`test.use({ storageState: authFile(user) })`). Only a
// test of the sign-in itself signs in again, and every sign-in waits until
// the one before it is far enough back to stay under the limit.
const SIGN_IN_GAP_MS = 4_000;
let lastSignIn = 0;

export async function waitForSignInSlot() {
  const wait = lastSignIn + SIGN_IN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastSignIn = Date.now();
}

/** Where the setup project keeps a user's signed-in session */
export const authFile = (user: string) =>
  path.resolve(__dirname, "../../playwright/.auth", `${user}.json`);

/** Signs in through Keycloak, as a user would from the home page */
export async function signIn(page: Page, user: string) {
  await page.goto("/");
  await waitForSignInSlot();
  await page.getByRole("button", { name: signInWithKeycloak }).first().click();

  // Seeded user: the username is also the password.
  const username = page.locator("input#username");
  await expect(username).toBeVisible({ timeout: 30_000 });
  await username.fill(user);
  await page.locator("input#password").fill(user);
  await page.locator("#kc-login").click();

  await expect(page).toHaveURL(/\/competences/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: signOut })).toBeVisible();
}
