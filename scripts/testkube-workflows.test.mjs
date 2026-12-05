import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { workflowCopy } from './cluster-verify.mjs';
import { readYaml } from './test-support/read-yaml.mjs';

const WORKFLOWS = ['osaan-ui-e2e', 'cluster-smoke', 'osaan-admin-ui-e2e'];
const MANIFESTS = fileURLToPath(new URL('../environments/osaan-dev/testkube', import.meta.url));
const readManifest = (name) => readYaml(join(MANIFESTS, `${name}.yaml`));

const playwrightRun = (name) =>
  readManifest(name).spec.steps.map((s) => s.shell ?? '').find((s) => s.includes('playwright test'));
const e2eSource = (file) => readFileSync(new URL(`../e2e/${file}`, import.meta.url), 'utf8');

const playwrightPackage = '@playwright/test';
const lockedPlaywright = () =>
  JSON.parse(e2eSource('package-lock.json')).packages[`node_modules/${playwrightPackage}`]?.version;

test('e2e pins Playwright to the exact locked version', () => {
  const declared = JSON.parse(e2eSource('package.json')).devDependencies[playwrightPackage];
  assert.match(declared, /^\d+\.\d+\.\d+$/, 'e2e/package.json must pin an exact Playwright version');
  assert.equal(declared, lockedPlaywright(), 'e2e/package.json must agree with e2e/package-lock.json');
});

for (const name of WORKFLOWS) {
  test(`${name} uses the browsers for the locked Playwright version`, () => {
    const version = lockedPlaywright();
    assert.ok(version, 'e2e/package-lock.json must lock @playwright/test');
    assert.equal(
      readManifest(name).spec.container.image,
      `mcr.microsoft.com/playwright:v${version}-noble`,
      `${name}'s image must match @playwright/test in e2e/package-lock.json`,
    );
  });
}

test('the admin specs stay out of osaan-ui-e2e', () => {
  assert.doesNotMatch(playwrightRun('osaan-ui-e2e'), /--config/);
  const [, ignored] = e2eSource('playwright.config.ts').match(/testIgnore: \[([^\]]*)\]/) ?? [];
  assert.ok(ignored?.includes('"admin/**"'), 'playwright.config.ts ignores admin/**');
  assert.ok(ignored?.includes('"smoke/**"'), 'playwright.config.ts ignores smoke/**');
});

// Under memory pressure a test pod is the first to wait, and among pods over
// their requests the first to be evicted: every other pod has priority 0 or more.
function testPriorityClass() {
  const declared = readdirSync(MANIFESTS)
    .map((file) => file.replace(/\.yaml$/, ''))
    .filter((file) => /^kind: PriorityClass$/m.test(readFileSync(join(MANIFESTS, `${file}.yaml`), 'utf8')));
  assert.equal(declared.length, 1, 'environments/osaan-dev/testkube declares one PriorityClass');
  return readManifest(declared[0]);
}

for (const name of WORKFLOWS) {
  test(`${name} and its -local copy run in the test priority class`, () => {
    const { metadata } = testPriorityClass();
    const workflow = readManifest(name);
    assert.equal(workflow.spec.pod?.priorityClassName, metadata.name);
    assert.deepEqual(workflowCopy(workflow, []).spec.pod, workflow.spec.pod);
  });
}
