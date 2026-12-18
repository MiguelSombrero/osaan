import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// WCAG 2.0, 2.1 and 2.2, levels A and AA. No axe rule is turned off and no element excluded
// without the product owner's approval.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Scans the page as it is shown and fails with every violation's rule and elements */
export async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  // axe does not report a button inside a link, which gives one control two tab stops
  await expect(page.locator("a button, button a, a a, button button")).toHaveCount(0);
}
