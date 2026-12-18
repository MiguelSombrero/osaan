import { test, expect, type Locator, type Page } from "@playwright/test";
import { logout, signIn, userMenu } from "../support/admin";
import { expectFocusIndicator, tabTo } from "../support/keyboard";

// The shell on a phone's width, with Tab, Shift+Tab, Enter, Escape and the arrow keys only: the
// skip link, the navigation, the language choice and sign-out are all in reach.
const skipLink = /^(skip to content|siirry sisältöön)$/i;
const openNavigation = /^(open menu|avaa valikko)$/i;
const skills = /^(skills|osaamiset)$/i;

const tab = (page: Page, target: Locator, key: "Tab" | "Shift+Tab" = "Tab") =>
  tabTo(page, target, key, expectFocusIndicator);

test.describe("the app shell at 375 px, keyboard only, as anna", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("reaches the skip link, the navigation, the language choice and sign-out", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "anna");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: skills })).toBeVisible();

    // The first stop of a page: past the whole top bar and navigation, to the content
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: skipLink })).toBeFocused();
    await expectFocusIndicator(page);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await expect(page).toHaveURL(/\/skills$/);

    // The navigation is behind the button, which has the focus again when it closes
    const openButton = page.getByRole("button", { name: openNavigation });
    await tab(page, openButton, "Shift+Tab");
    await page.keyboard.press("Enter");
    const navigation = page.getByRole("navigation");
    await expect(navigation).toBeVisible();
    await tab(page, navigation.getByRole("link", { name: skills }));
    await page.keyboard.press("Escape");
    await expect(navigation).toHaveCount(0);
    await expect(openButton).toBeFocused();

    // The user menu: the language, then sign-out
    const menuButton = page.getByRole("button", { name: userMenu });
    await tab(page, menuButton);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitemradio", { name: "Suomi" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expectFocusIndicator(page);
    await expect(page.getByRole("menuitemradio", { name: "English" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(menuButton).toBeFocused();

    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expectFocusIndicator(page);
    await expect(page.getByRole("menuitem", { name: logout })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.locator("input#username")).toBeVisible({ timeout: 30_000 });
  });
});
