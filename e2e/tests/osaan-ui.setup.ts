import { test as setup } from "@playwright/test";
import { authFile, signIn } from "./support/sign-in";

// The users the tests of osaan-ui.spec.ts need signed in: mikko (subscriptions
// and manager search) and petri (competences). The sign-out test signs in
// for itself, as it ends its session.
for (const user of ["mikko", "petri"]) {
  setup(`sign in ${user}`, async ({ page }) => {
    await signIn(page, user);
    await page.context().storageState({ path: authFile(user) });
  });
}
