import { expect, type Locator, type Page } from "@playwright/test";

// The focused element must be in sight: not entirely under the save bar or another layer.
// Polled, as a browser may still be scrolling to it.
export async function expectFocusInSight(page: Page) {
  const hidden = () =>
    page.evaluate(() => {
      const focused = document.activeElement as HTMLElement | null;
      // Also skipped: the overlay `next dev` adds on a local preview, which no built app has
      if (!focused || focused === document.body || focused.localName === "nextjs-portal") return null;
      const box = focused.getBoundingClientRect();
      const points = [0.5, 0.05, 0.95].flatMap((x) =>
        [0.5, 0.1, 0.9].map((y) => [box.left + box.width * x, box.top + box.height * y]),
      );
      const seen = points.some(([x, y]) => {
        const top = document.elementFromPoint(x, y);
        return !!top && (focused === top || focused.contains(top) || !!focused.closest("label")?.contains(top));
      });
      if (seen && getComputedStyle(focused).opacity !== "0") return null;
      return `${focused.outerHTML.slice(0, 100)} at ${Math.round(box.top)} of ${window.innerHeight}`;
    });
  await expect.poll(hidden, { message: "the focused element is in sight", timeout: 3_000 }).toBeNull();
}

/** Presses Tab, or Shift+Tab, until `target` has focus, checking every element focused on the way */
export async function tabTo(
  page: Page,
  target: Locator,
  key: "Tab" | "Shift+Tab" | "Alt+Tab" = "Tab",
  // Run on every element focused on the way, besides that it is in sight
  alsoCheck: (page: Page) => Promise<void> = async () => {},
) {
  await expect(target.first()).toBeAttached();
  for (let presses = 0; presses < 300; presses++) {
    await page.keyboard.press(key);
    await expectFocusInSight(page);
    await alsoCheck(page);
    if (await target.and(page.locator(":focus")).count()) return;
  }
  throw new Error(`${key} never reached ${target}`);
}

/**
 * The focused element must look different focused than not: a pixel comparison of its box and the
 * ring around it, taken as it is and after it loses focus, so that any indicator counts (an
 * outline, a border, a background) and none is assumed. The padding stays short of a tooltip,
 * which would count as one.
 */
export async function expectFocusIndicator(page: Page) {
  const focused = await page.evaluateHandle(() => document.activeElement);
  const element = focused.asElement();
  if (!element || (await element.evaluate((el) => el === document.body))) return;
  const { box, html } = await element.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { box: { x: r.left, y: r.top, width: r.width, height: r.height }, html: el.outerHTML.slice(0, 100) };
  });
  const pad = 6;
  const viewport = page.viewportSize()!;
  const x = Math.max(0, box.x - pad);
  const y = Math.max(0, box.y - pad);
  const clip = {
    x,
    y,
    width: Math.min(viewport.width, box.x + box.width + pad) - x,
    height: Math.min(viewport.height, box.y + box.height + pad) - y,
  };
  if (clip.width <= 0 || clip.height <= 0) return;

  const look = () => page.screenshot({ clip, animations: "disabled", caret: "hide" });
  const withFocus = await look();
  await element.evaluate((el) => (el as HTMLElement).blur());
  const without = await look();
  await element.evaluate((el) => (el as HTMLElement).focus());
  expect(withFocus.equals(without), `a visible focus indicator on the focused element: ${html}`).toBe(false);
}
