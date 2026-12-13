import { test as setup } from "@playwright/test";
import { authFile, signIn } from "./support/sign-in";

// The users the tests of osaan-ui.spec.ts need signed in: mikko (subscriptions
// and manager search), petri (competences) and anna (the keyboard flows). The sign-out tests sign in
// for themselves, as they end their sessions.
for (const user of ["mikko", "petri", "anna"]) {
  setup(`sign in ${user}`, async ({ page }) => {
    await signIn(page, user);
    await page.context().storageState({ path: authFile(user) });
  });
}
