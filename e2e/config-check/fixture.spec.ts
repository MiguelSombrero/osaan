import { test } from "@playwright/test";

/* Two tests the runner may schedule on two workers at once, as it does the
   sign-in tests when the config leaves the worker count open. */
for (const name of ["first", "second"]) {
  test(name, async () => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  });
}
