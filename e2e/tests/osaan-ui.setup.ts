import { test as setup } from "@playwright/test";
import { authFile, signIn } from "./support/sign-in";

// Save sessions for the UI flows and the project owner and non-manager access checks.
for (const user of ["mikko", "petri", "anna", "liisa", "sari"]) {
  setup(`sign in ${user}`, async ({ page }) => {
    await signIn(page, user);
    await page.context().storageState({ path: authFile(user) });
  });
}
