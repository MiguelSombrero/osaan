import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const tests = new URL("../tests/", import.meta.url);

// Playwright's own `test` opens pages whose uncaught errors nobody hears. The smoke tests open none.
test("every UI spec takes `test` from support/test", () => {
  const specs = readdirSync(tests, { recursive: true }).filter(
    (file) => /\.(spec|setup)\.ts$/.test(file) && !file.startsWith("smoke"),
  );
  assert.ok(specs.length > 0);
  const unchecked = specs.filter((file) =>
    /import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*["']@playwright\/test["']/.test(readFileSync(new URL(file, tests), "utf8")),
  );
  assert.deepEqual(unchecked, []);
});
