import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// Run from e2e/: the workers' own config settings are the thing under test, so
// the run is the real config's, pointed at a fixture instead of Keycloak.
function run(...args) {
  const { CI, ...env } = process.env;
  // A file, not stdout: dotenv prints its own line there.
  const dir = mkdtempSync(join(tmpdir(), "osaan-workers-"));
  const output = join(dir, "report.json");
  const result = spawnSync(
    "npx",
    ["--no-install", "playwright", "test", "--config", "config-check/playwright.config.ts", ...args],
    { cwd: new URL("..", import.meta.url), env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: output }, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(readFileSync(output, "utf8"));
  rmSync(dir, { recursive: true });
  const runs = report.suites.flatMap((file) => file.specs).flatMap((spec) => spec.tests).flatMap((t) => t.results);
  const spans = runs.map((r) => [Date.parse(r.startTime), Date.parse(r.startTime) + r.duration]).sort((a, b) => a[0] - b[0]);
  return {
    workers: report.config.metadata.actualWorkers,
    tests: spans.length,
    overlap: spans.some(([, end], i) => i + 1 < spans.length && spans[i + 1][0] < end),
  };
}

test("with CI unset and no worker flag the suite runs one worker, so no two sign-ins overlap", () => {
  assert.deepEqual(run(), { workers: 1, tests: 2, overlap: false });
});

test("the fixture sees two workers overlap when they are allowed", { skip: availableParallelism() < 2 && "needs a multi-core host" }, () => {
  assert.deepEqual(run("--workers=2"), { workers: 2, tests: 2, overlap: true });
});
