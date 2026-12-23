import { test as base, expect, type BrowserContext } from "@playwright/test";

export * from "@playwright/test";

/** WebKit reports a request that a navigation cancels as a page error, though nothing was thrown. */
const CANCELLED_REQUEST = /^Fetch API cannot load \S+ due to access control checks\./;

/** Playwright's `test`, failing on an uncaught exception in any page. UI specs import it from here. */
export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ browser }, use) => {
      const errors: string[] = [];
      const watch = (context: BrowserContext) =>
        context.on("weberror", (webError) => {
          const error = webError.error();
          const text = error.stack || error.message;
          if (!CANCELLED_REQUEST.test(text)) errors.push(`${webError.page()?.url()}: ${text}`);
        });
      // The `context` fixture and `browser.newPage` make theirs through `newContext` too.
      const newContext = browser.newContext;
      browser.newContext = async (options) => {
        const context = await newContext.call(browser, options);
        watch(context);
        return context;
      };
      await use();
      browser.newContext = newContext;
      expect(errors, "uncaught errors in the pages").toEqual([]);
    },
    { auto: true },
  ],
});
