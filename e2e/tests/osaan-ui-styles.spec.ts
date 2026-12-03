import { test, expect } from "@playwright/test";

// Styling regression for the user UI's Tailwind setup. It uses the signed-out
// home page, so it needs no sign-in and no data, and it passes unchanged
// before and after a Tailwind upgrade: the values below are the app's own
// theme (ui/osaan-ui/src/app/globals.css), not Tailwind's defaults.
const signInWithKeycloak = /sign in with keycloak|kirjaudu keycloakilla/i;

const saffron600 = "rgb(196, 122, 30)"; // #c47a1e
const stone950 = "rgb(26, 23, 20)"; // #1a1714; Tailwind's own stone-950 is #0c0a09
const background = "rgb(250, 249, 247)"; // #faf9f7

test.describe("user UI styling", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("custom theme colours and fonts are applied", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    // A custom colour overriding a Tailwind default (text-stone-950).
    await expect(heading).toHaveCSS("color", stone950);
    // The custom font-display utility, over the next/font variable.
    await expect(heading).toHaveCSS("font-family", /fraunces/i);
    await expect(page.locator("body")).toHaveCSS("background-color", background);
    // A custom colour (bg-saffron-600). The button is disabled and grey
    // while the session loads, so this waits for it.
    await expect(
      page.getByRole("button", { name: signInWithKeycloak }).first(),
    ).toHaveCSS("background-color", saffron600);
  });

  test("the hero heading follows the sm breakpoint", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await page.setViewportSize({ width: 375, height: 800 });
    await expect(heading).toHaveCSS("font-size", "48px"); // text-5xl
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(heading).toHaveCSS("font-size", "60px"); // sm:text-6xl
  });

  test("keyboard focus shows the saffron outline", async ({ page }) => {
    const signIn = page.getByRole("button", { name: signInWithKeycloak }).first();
    await expect(signIn).toBeEnabled();

    // A key press first, so the browser treats the focus as the keyboard's
    // and matches :focus-visible. Focus is then set directly: macOS WebKit
    // skips buttons when tabbing, Linux WebKit, Chromium and Firefox do not.
    await page.keyboard.press("Tab");
    await signIn.focus();
    await expect(signIn).toBeFocused();

    await expect(signIn).toHaveCSS("outline-style", "solid");
    await expect(signIn).toHaveCSS("outline-width", "2px");
    await expect(signIn).toHaveCSS("outline-offset", "2px");
    await expect(signIn).toHaveCSS("outline-color", saffron600);
  });
});
