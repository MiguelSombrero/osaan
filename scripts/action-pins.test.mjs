import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseYaml } from './test-support/read-yaml.mjs';

const COMMIT_REF = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/i;
const IMAGE_DIGEST = /^docker:\/\/[^@\s]+@sha256:[0-9a-f]{64}$/;
const VERSIONED_USE = /^([ \t]*(?:-[ \t]+)?(?:uses|'uses'|"uses"):[ \t]*)(?:'([^'\s]+)'|"([^"\s]+)"|([^\s#'"]+))[ \t]+#[ \t]+(v\d+\.\d+\.\d+)[ \t]*\r?$/gm;

function calls(workflow) {
  assert.ok(workflow.jobs, workflow.Error ?? 'workflow must have jobs');
  const found = new Map();
  for (const [name, job] of Object.entries(workflow.jobs)) {
    if (Object.hasOwn(job, 'uses')) found.set(`jobs.${name}.uses`, job.uses);
    for (const [index, step] of (job.steps ?? []).entries()) {
      if (Object.hasOwn(step, 'uses')) found.set(`jobs.${name}.steps[${index}].uses`, step.uses);
    }
  }
  return found;
}

function pinProblems(source) {
  // A second parse exposes the inline version comments as values.
  const annotated = source.replace(VERSIONED_USE, (_, key, single, double, plain, version) =>
    key + JSON.stringify([single ?? double ?? plain, version]));
  const annotatedCalls = calls(parseYaml(annotated));
  const problems = [];
  for (const [path, ref] of calls(parseYaml(source))) {
    if (typeof ref === 'string' && ref.startsWith('./')) continue;
    if (typeof ref === 'string' && ref.startsWith('docker://')) {
      if (!IMAGE_DIGEST.test(ref)) problems.push(`${path}: ${ref} must use a SHA-256 digest`);
    } else if (typeof ref !== 'string' || !COMMIT_REF.test(ref)) {
      problems.push(`${path}: ${ref} must use a full 40-character commit SHA`);
    } else if (!Array.isArray(annotatedCalls.get(path)) || annotatedCalls.get(path)[0] !== ref) {
      problems.push(`${path}: ${ref} must have a trailing # vX.Y.Z version comment`);
    }
  }
  return problems;
}

const SHA = 'a'.repeat(40);
const DIGEST = 'b'.repeat(64);
const action = `actions/checkout@${SHA}`;

test('commit pins with release comments, local references, and Docker digests pass', () => {
  assert.deepEqual(pinProblems(`jobs:
  verify:
    steps:
      - uses: "${action}" # v7.0.1
      - uses: ./local-action
      - uses: docker://registry.example:5000/test@sha256:${DIGEST}
  reusable:
    uses: org/repo/.github/workflows/test.yml@${SHA} # v1.2.3
  local:
    uses: ./.github/workflows/test.yml
`), []);
});

test('mutable tags, abbreviated or non-hex SHAs, and Docker tags fail', () => {
  assert.deepEqual(pinProblems(`jobs:
  verify:
    steps:
      - uses: actions/checkout@v7
      - uses: actions/checkout@${SHA.slice(1)} # v7.0.1
      - uses: actions/checkout@${SHA.slice(1)}z # v7.0.1
      - uses: docker://alpine:3.24
  reusable:
    uses: org/repo/.github/workflows/test.yml@main
  flow: {steps: [{uses: actions/checkout@v7}]}
`).map((problem) => problem.split(': ')[0]).sort(), [
    'jobs.flow.steps[0].uses', 'jobs.reusable.uses',
    'jobs.verify.steps[0].uses', 'jobs.verify.steps[1].uses', 'jobs.verify.steps[2].uses',
    'jobs.verify.steps[3].uses',
  ]);
});

test('version comments must annotate the call, including when a pin is reused', () => {
  assert.deepEqual(pinProblems(`jobs:
  verify:
    steps:
      - uses: ${action} # v7.0.1
      - uses: ${action}
      - uses: ${action} # release v7.0.1
      - run: |
          uses: ${action} # v7.0.1
          uses: actions/checkout@v7
`), [1, 2].map((index) =>
    `jobs.verify.steps[${index}].uses: ${action} must have a trailing # vX.Y.Z version comment`));
});

const workflowDir = new URL('../.github/workflows/', import.meta.url);
const workflowFiles = readdirSync(workflowDir).filter((entry) => /\.ya?ml$/.test(entry));
const readWorkflow = (file) => readFileSync(new URL(file, workflowDir), 'utf8');
for (const file of workflowFiles) {
  test(`${file} pins every action and reusable workflow`, () => {
    assert.deepEqual(pinProblems(readWorkflow(file)), []);
  });
}

// Only a pull request fails on a fixable finding: a base-image CVE must not
// block an unrelated fix.
const trivySteps = workflowFiles.flatMap((file) =>
  Object.entries(parseYaml(readWorkflow(file)).jobs).flatMap(([job, { steps = [] }]) =>
    steps.filter((step) => step.uses?.startsWith('aquasecurity/trivy-action@'))
      .map((step) => ({ file, job, inputs: step.with ?? {} }))));
const failing = trivySteps.filter(({ inputs }) => !['', '0'].includes(String(inputs['exit-code'] ?? '')));

test('a Trivy step that can fail does so only on a fixable HIGH or CRITICAL finding', () => {
  for (const { file, job, inputs } of failing) {
    assert.equal(inputs.severity, 'HIGH,CRITICAL', `${file} ${job}`);
    assert.equal(String(inputs['ignore-unfixed']), 'true', `${file} ${job}`);
  }
});

test('only a pull request\'s dependency scan and the release\'s image scan fail, and what follows waits for them', () => {
  assert.deepEqual(failing.map(({ file, job }) => `${file}:${job}`), ['release.yml:scan', 'verify.yml:vulnerabilities']);
  const passed = parseYaml(readWorkflow('verify.yml')).jobs['verify-passed'];
  // It runs `always()`, so a result it does not read passes whatever it is.
  assert.ok(passed.needs.includes('vulnerabilities'), 'verify-passed must need vulnerabilities');
  assert.ok(passed.steps[0].run.includes('needs.vulnerabilities.result'), "verify-passed must read vulnerabilities' result");
  // A job that needs `scan` without an `if` runs only after it succeeded.
  const publish = parseYaml(readWorkflow('release.yml')).jobs.publish;
  assert.ok(publish.needs.includes('scan'), 'publish must need scan');
  assert.doesNotMatch(String(publish.if), /always\(\)|failure\(\)|cancelled\(\)/, 'publish must not run after a failed scan');
});
