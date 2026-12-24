import { test, expect } from "./support/test";
import { authFile } from "./support/sign-in";

// The values are the app's own tokens (ui/osaan-ui/src/app/globals.css), not Tailwind's defaults,
// so the test passes unchanged across a Tailwind upgrade.
const signInButton = /^(sign in|kirjaudu sisään)$/i;

const background = "rgb(251, 245, 242)"; // --background
const frame = "rgb(71, 21, 64)"; // --frame
const frameText = "rgb(255, 243, 248)"; // --frame-text
const accent = "rgb(255, 174, 114)"; // --accent, also the focus ring on the frame

test.describe("user UI styling", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("custom theme colours and fonts are applied", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCSS("color", frameText);
    // The custom font-display utility, over the next/font variable.
    await expect(heading).toHaveCSS("font-family", /fraunces/i);
    await expect(page.locator("body")).toHaveCSS("background-color", background);
    await expect(page.getByRole("banner")).toHaveCSS("background-color", frame);
    await expect(page.getByRole("contentinfo")).toHaveCSS("background-color", frame);
    // The button is disabled and grey while the session loads, so this waits for it.
    await expect(
      page.getByRole("button", { name: signInButton }).first(),
    ).toHaveCSS("background-color", accent);
  });

  test("the hero heading follows the sm breakpoint", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await page.setViewportSize({ width: 375, height: 800 });
    await expect(heading).toHaveCSS("font-size", "48px"); // text-5xl
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(heading).toHaveCSS("font-size", "60px"); // sm:text-6xl
  });

  test("keyboard focus shows the outline of the frame it sits on", async ({ page }) => {
    const signIn = page.getByRole("button", { name: signInButton }).first();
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
    await expect(signIn).toHaveCSS("outline-color", accent);
  });
});

test.describe("user UI with reduced motion", () => {
  test.use({ storageState: authFile("mikko") });

  test("nothing moves on Find talent", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/manager");
    await expect(page.getByRole("combobox")).toBeVisible();

    // The computed styles, not only what runs now: a short animation may have ended already.
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("*")]
        .filter((element) => {
          const style = getComputedStyle(element);
          return (
            style.animationName !== "none" ||
            style.transitionDuration.split(",").some((duration) => parseFloat(duration) > 0)
          );
        })
        .map((element) => element.outerHTML.slice(0, 80)),
    );
    expect(moving).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

test.describe("user UI layout on My skills", () => {
  test.use({ storageState: authFile("mikko") });

  for (const width of [1440, 1920]) {
    test(`Browse & Add Skills is centred beside the panel at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/competences");
      const heading = page.getByRole("heading", { name: /^(browse & add skills|selaa ja lisää osaamisia)$/i });
      await expect(heading).toBeVisible();

      const space = await heading.evaluate((element) => {
        const block = element.parentElement!.parentElement!;
        const panel = block.parentElement!.previousElementSibling!;
        // clientWidth leaves out a visible scroll bar
        return {
          left: block.getBoundingClientRect().left - panel.getBoundingClientRect().right,
          right: document.documentElement.clientWidth - block.getBoundingClientRect().right,
        };
      });
      expect(Math.abs(space.left - space.right), JSON.stringify(space)).toBeLessThanOrEqual(1);
    });
  }
});
