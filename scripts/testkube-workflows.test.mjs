import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { workflowCopy } from './cluster-verify.mjs';
import { readYaml } from './test-support/read-yaml.mjs';

// What iteration 1 task 13, and for the admin UI iteration 2 task 06, chose
// from measured runs: the workflow pods may use no more than this without a new
// measurement.
const BUDGETS = {
  'osaan-ui-e2e': { workers: 1, request: '1280Mi', limit: '2Gi' },
  'cluster-smoke': { workers: 1, request: '256Mi', limit: '512Mi' },
  'osaan-admin-ui-e2e': { workers: 1, request: '640Mi', limit: '1Gi' },
};

const MANIFESTS = fileURLToPath(new URL('../environments/osaan-dev/testkube', import.meta.url));
let decoder;

before(() => {
  // Let Helm parse the YAML offline, without a cluster or a YAML package.
  decoder = mkdtempSync(join(tmpdir(), 'testkube-workflows-'));
  mkdirSync(join(decoder, 'templates'));
  writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
  writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
});

after(() => {
  if (decoder) rmSync(decoder, { recursive: true, force: true });
});

function readWorkflow(name) {
  const json = execFileSync('helm', [
    'template', 'decoder', decoder, '--set-file', `manifest=${join(MANIFESTS, `${name}.yaml`)}`,
  ], { encoding: 'utf8' });
  return JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
}

function bytes(quantity) {
  const match = String(quantity).match(/^(\d+(?:\.\d+)?)(Mi|Gi)$/);
  assert.ok(match, `memory is written in Mi or Gi, not "${quantity}"`);
  return Number(match[1]) * (match[2] === 'Gi' ? 1024 ** 3 : 1024 ** 2);
}

for (const [name, budget] of Object.entries(BUDGETS)) {
  test(`${name} runs a fixed number of Playwright workers in a bounded pod`, () => {
    const workflow = readWorkflow(name);
    assert.equal(workflow.kind, 'TestWorkflow');

    // Testkube sets CI=1, which the Playwright config reads; the command line
    // says it here, whatever the config or the environment does.
    const runs = workflow.spec.steps.map((s) => s.shell ?? '').filter((s) => s.includes('playwright test'));
    assert.equal(runs.length, 1, 'one step runs the tests');
    const workers = runs[0].match(/--workers[= ](\d+)(?:\s|$)/);
    assert.ok(workers, `"${runs[0].trim()}" must set --workers`);
    assert.ok(Number(workers[1]) >= 1 && Number(workers[1]) <= budget.workers, `at most ${budget.workers} worker(s)`);

    const { requests, limits } = workflow.spec.container.resources;
    assert.ok(bytes(requests.memory) <= bytes(budget.request), `request ${requests.memory} is above ${budget.request}`);
    assert.ok(bytes(limits.memory) <= bytes(budget.limit), `limit ${limits.memory} is above ${budget.limit}`);
    assert.ok(bytes(requests.memory) <= bytes(limits.memory));
    // A step's own container settings would override the bounds above.
    for (const step of workflow.spec.steps) assert.equal(step.container?.resources, undefined, step.name);
  });

  test(`cluster-verify's -local copy of ${name} keeps its workers and memory bounds`, () => {
    const workflow = readWorkflow(name);
    const copy = workflowCopy(workflow, [{ path: 'e2e/package.json', content: '{}' }]);
    assert.equal(copy.metadata.name, `${name}-local`);
    assert.deepEqual(copy.spec.container, workflow.spec.container);
    assert.deepEqual(copy.spec.steps, workflow.spec.steps);
  });
}

test('the e2e workflow runs every browser project in the Playwright config', () => {
  const [run] = readWorkflow('osaan-ui-e2e').spec.steps.map((s) => s.shell ?? '').filter((s) => s.includes('playwright test'));
  assert.doesNotMatch(run, /--project|--grep|--shard/);
});

const playwrightRun = (name) =>
  readWorkflow(name).spec.steps.map((s) => s.shell ?? '').find((s) => s.includes('playwright test'));
const e2eSource = (file) => readFileSync(new URL(`../e2e/${file}`, import.meta.url), 'utf8');

test('the admin e2e workflow runs the admin specs in Chromium only', () => {
  assert.match(playwrightRun('osaan-admin-ui-e2e'), /--config playwright\.admin\.config\.ts/);
  const config = e2eSource('playwright.admin.config.ts');
  assert.match(config, /testDir: "\.\/tests\/admin"/);
  assert.deepEqual([...config.matchAll(/devices\["([^"]+)"\]/g)].map((m) => m[1]), ['Desktop Chrome']);
});

test('the admin specs stay out of osaan-ui-e2e', () => {
  assert.doesNotMatch(playwrightRun('osaan-ui-e2e'), /--config/);
  const [, ignored] = e2eSource('playwright.config.ts').match(/testIgnore: \[([^\]]*)\]/) ?? [];
  assert.ok(ignored?.includes('"admin/**"'), 'playwright.config.ts ignores admin/**');
  assert.ok(ignored?.includes('"smoke/**"'), 'playwright.config.ts ignores smoke/**');
});

// Testkube 2.16 matches a v1 trigger with a nameRegex only through
// namespaceRegex; scripts/testkube-triggers.test.mjs holds the rule.
test('an image update of either admin UI deployment, and of no other, triggers the admin e2e workflow', () => {
  const trigger = readWorkflow('osaan-admin-ui-e2e-trigger');
  assert.equal(trigger.kind, 'TestTrigger');
  assert.equal(trigger.spec.resource, 'deployment');
  assert.equal(trigger.spec.event, 'deployment-image-update');
  assert.equal(trigger.spec.execution, 'testworkflow');
  assert.equal(trigger.spec.testSelector.name, 'osaan-admin-ui-e2e');
  assert.equal(trigger.spec.concurrencyPolicy, 'replace');

  const { nameRegex, namespaceRegex, ...others } = trigger.spec.resourceSelector;
  assert.deepEqual(others, {});
  const matches = (regex, names) => names.filter((n) => new RegExp(regex).test(n));
  assert.deepEqual(matches(namespaceRegex, ['osaan-dev', 'testkube', 'osaan-dev-2']), ['osaan-dev']);
  const deployments = ['osaan-admin-ui', 'osaan-admin-backend', 'osaan-ui'].map((app) => {
    const { name } = readYaml(fileURLToPath(new URL(`../environments/osaan-dev/values/${app}.yaml`, import.meta.url)));
    return `${name}-dep`;
  });
  assert.deepEqual(matches(nameRegex, [...deployments, 'skill-catalog-service-dep', 'osaan-admin-ui-dep-canary']), [
    'osaan-admin-ui-dep',
    'osaan-admin-backend-dep',
  ]);
});

// Under memory pressure a test pod is the first to wait, and among pods over
// their requests the first to be evicted: every other pod has priority 0 or more.
function testPriorityClass() {
  const declared = readdirSync(MANIFESTS)
    .map((file) => file.replace(/\.yaml$/, ''))
    .filter((file) => /^kind: PriorityClass$/m.test(readFileSync(join(MANIFESTS, `${file}.yaml`), 'utf8')));
  assert.equal(declared.length, 1, 'environments/osaan-dev/testkube declares one PriorityClass');
  return readWorkflow(declared[0]);
}

test('the test priority class is below every other pod and preempts none', () => {
  const priority = testPriorityClass();
  assert.ok(priority.value < 0, `${priority.value} is not below the default priority`);
  assert.notEqual(priority.globalDefault, true);
  assert.equal(priority.preemptionPolicy, 'Never');
});

for (const name of Object.keys(BUDGETS)) {
  test(`${name} and its -local copy run in the test priority class`, () => {
    const { metadata } = testPriorityClass();
    const workflow = readWorkflow(name);
    assert.equal(workflow.spec.pod?.priorityClassName, metadata.name);
    assert.deepEqual(workflowCopy(workflow, []).spec.pod, workflow.spec.pod);
  });
}
