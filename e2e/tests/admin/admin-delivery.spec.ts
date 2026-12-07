import { test, expect, type APIResponse } from "@playwright/test";

// What the frontend's nginx adds to what it serves. No browser and no sign-in:
// the page and its files are public.
function expectSecurityHeaders(response: APIResponse) {
  expect(response.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "content-security-policy": "frame-ancestors 'none'",
  });
}

test("the page and its script are sent compressed, with the security and cache headers", async ({ request }) => {
  const page = await request.get("/skills");
  expectSecurityHeaders(page);
  expect(page.headers()).toMatchObject({ "content-encoding": "gzip", "cache-control": "no-cache" });

  const script = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  expect(script, "the page names its script").toBeDefined();
  const asset = await request.get(script!);
  expectSecurityHeaders(asset);
  expect(asset.headers()).toMatchObject({
    "content-encoding": "gzip",
    "cache-control": "public, max-age=31536000, immutable",
  });
});
