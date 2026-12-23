import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runClusterVerify } from './cluster-verify.mjs';
import { ambientNamespaces, commandDiagnostics } from './failure-diagnostics.mjs';
import { repositoryFiles } from './lib/git.mjs';
import { createFixture } from './test-support/lock-fixture.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const SECRET = 'planted-credential-7f3a';
const EXECUTION = '6b2b56727437cded1f2d7c9a';
// As Testkube's CLI prints it when it starts a run.
const CLI = `Test Workflow Execution:
Name:                 osaan-ui-e2e-local
Execution ID:         ${EXECUTION}
Execution name:       osaan-ui-e2e-local-64
Execution namespace:  \nExecution number:     64
`;
const STARTED = '2026-12-23T10:00:00Z';
const DURING = '2026-12-23T10:02:00.000Z';
const SMOKE_503 = `Error: osaan.dev.test/ returned 503\nauthorization: Bearer ${SECRET}\n`;

const record = (fields) => JSON.stringify({
  authority: 'osaan.dev.test', path: `/?code=${SECRET}`, response_code: 503, response_flags: '-',
  start_time: DURING, upstream_transport_failure_reason: null, ...fields,
});
const pod = (namespace, name, startedAt = '2026-12-23T08:00:00Z') => ({
  metadata: { namespace, name },
  status: { conditions: [{ type: 'Ready', status: 'True' }], containerStatuses: [{ state: { running: { startedAt } } }] },
});
const namespace = (name, ambient) => ({ metadata: { name, labels: ambient ? { 'istio.io/dataplane-mode': 'ambient' } : {} } });

// The cluster as its read-only answers; every call is kept, so a test can say what was asked.
function cluster(overrides = {}) {
  const state = {
    execution: { id: EXECUTION, name: 'osaan-ui-e2e-local-64', result: { status: 'failed', startedAt: STARTED, finishedAt: '2026-12-23T10:05:00Z' } },
    gateway: [],
    direct: true,
    expired: [],
    pods: [pod('osaan-dev', 'osaan-ui-dep-aaa-1'), pod('istio-system', 'istio-ingressgateway-ccc-1')],
    namespaces: [namespace('osaan-dev', true), namespace('keycloak', true)],
    declared: 'osaan-dev keycloak',
    ...overrides,
  };
  const calls = [];
  const runner = async (cmd, args) => {
    const line = [cmd, ...args].join(' ');
    calls.push(line);
    const answer = (value) => ({ stdout: typeof value === 'string' ? value : JSON.stringify(value) });
    if (line.includes('/test-workflow-executions/')) return answer(state.execution);
    if (line.includes('/proxy/_next/static/')) {
      if (!state.direct) throw new Error('503');
      return answer('script');
    }
    if (line.includes(' logs ')) return answer(state.gateway.join('\n'));
    if (line.includes('get httproutes')) {
      return answer({ items: [
        { metadata: { namespace: 'osaan-dev' }, spec: { hostnames: ['osaan.dev.test'], rules: [{ backendRefs: [{ name: 'osaan-ui', port: 80 }] }] } },
        { metadata: { namespace: 'keycloak' }, spec: { hostnames: ['keycloak.dev.test'], rules: [{ backendRefs: [{ name: 'osaan-keycloak-service', port: 8080 }] }] } },
      ] });
    }
    if (line.includes('get namespaces')) return answer({ items: state.namespaces });
    if (line.includes('get pods')) return answer({ items: state.pods });
    if (cmd === 'git' && args[0] === 'grep') return answer('origin/dev:argocd/namespaces.yaml');
    if (cmd === 'git') {
      return answer(state.declared.split(' ').map((name) => `kind: Namespace\nmetadata: {name: ${name}, labels: {istio.io/dataplane-mode: ambient}}`).join('\n---\n'));
    }
    throw new Error(`unexpected call: ${line}`);
  };
  const certificates = async () => ({ workloads: state.expired.map((name) => ({ name, expires: '2026-12-22T00:00:00Z' })), unchecked: [] });
  return { state, calls, runner, certificates };
}

function harness(t, { fake = cluster(), command = 'cluster-verify', ...options } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'failure-diagnostics-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const trials = [];
  const create = () => commandDiagnostics({
    command, dir, enabled: true, branch: 'b', runner: fake.runner, certificates: fake.certificates, record: (entry) => trials.push(entry), ...options,
  });
  const fail = async (output, { step = 'run osaan-ui-e2e-local' } = {}) => {
    const diagnostics = create();
    diagnostics.started(step);
    diagnostics.output.write(CLI + output);
    return (await diagnostics.failed(new Error('workflow osaan-ui-e2e-local failed'), { gateway: true }))?.join('\n');
  };
  const pass = async (step = 'run osaan-ui-e2e-local') => {
    const diagnostics = create();
    diagnostics.started(step);
    await diagnostics.passed();
  };
  return { dir, trials, fail, pass, create, fake };
}

const named = (report) => /^diagnosis: (\S+)/m.exec(report)?.[1] ?? null;
const EXPIRED = record({ response_flags: 'UF', upstream_transport_failure_reason: 'TLS_error:|268435581:SSL_routines:OPENSSL_internal:CERTIFICATE_VERIFY_FAILED:certificate has expired' });
const SCRIPT = record({ path: '/_next/static/chunks/app.js', response_flags: 'UC' });

test('one 503 is told from another by its own evidence, and names the cause status of the log', async (t) => {
  for (const [id, status, evidence, fake] of [
    ['mesh-certificate-expiry', 'Suspected', /certificate has expired/, { gateway: [EXPIRED] }],
    ['mesh-certificate-expiry', 'Suspected', /osaan-dev\/deploy\/osaan-ui-dep/, { expired: ['osaan-dev/deploy/osaan-ui-dep'] }],
    ['gateway-script-503', 'Confirmed', /1 script request.*directly/, { gateway: [SCRIPT] }],
    ['mesh-label-survives-revert', 'Confirmed', /osaan-dev/, { declared: 'keycloak' }],
  ]) {
    const report = await harness(t, { fake: cluster(fake) }).fail(SMOKE_503);
    assert.equal(named(report), id, report);
    assert.match(report, new RegExp(`cause ${status}`));
    assert.match(report, evidence);
    assert.equal(report.match(/^next check: /gm).length, 1, report);
  }
});

test('a script 503 is found when the browser test shows only a timeout', async (t) => {
  assert.equal(named(await harness(t, { fake: cluster({ gateway: [SCRIPT] }) }).fail('Test timeout of 60000ms exceeded')), 'gateway-script-503');
});

test('a 503 without distinguishing evidence names no diagnosis and says what is missing', async (t) => {
  for (const [why, fake, missing] of [
    ['a 503 alone', {}, /mesh-certificate-expiry: no expired certificate/],
    ['a certificate of a workload not on the path', { expired: ['osaan-dev/deploy/employee-service-dep'] }, /mesh-certificate-expiry: no expired certificate/],
    ['the UI fails directly too', { gateway: [SCRIPT], direct: false }, /gateway-script-503: .*directly/],
    ['the UI was rolling out', { gateway: [SCRIPT], pods: [pod('osaan-dev', 'osaan-ui-dep-aaa-1', DURING)] }, /gateway-script-503: .*started during the run/],
    ['evidence for two causes', { gateway: [EXPIRED], declared: 'keycloak' }, /mesh-certificate-expiry: supported[\s\S]*mesh-label-survives-revert: supported/],
    ['a gateway record from before the run', { gateway: [record({ ...JSON.parse(EXPIRED), start_time: '2026-12-23T09:00:00Z' })] }, /mesh-certificate-expiry: no expired certificate/],
  ]) {
    const { fail, trials } = harness(t, { fake: cluster(fake) });
    const report = await fail(SMOKE_503);
    assert.equal(named(report), null, `${why}: ${report}`);
    assert.match(report, missing, why);
    assert.deepEqual(trials.map((l) => [l.id, l.result]), [['cluster-verify.unknown', 'inconclusive']], why);
  }
});

test('the diagnosis reads the execution this run started, whatever ran since', async (t) => {
  const { fail, fake } = harness(t, { fake: cluster({ gateway: [EXPIRED] }) });
  assert.match(await fail(SMOKE_503), /execution osaan-ui-e2e-local-64 \(failed\)/);
  const testkube = fake.calls.filter((c) => c.includes('testkube-api-server'));
  assert.equal(testkube.length, 1);
  assert.ok(testkube[0].endsWith(`/test-workflow-executions/${EXECUTION}`), testkube[0]);
  // Only reads, so no probe can change the cluster or start a test.
  for (const call of fake.calls) assert.match(call, /^(kubectl --context k3d-osaan-dev (-n \S+ )?(get|logs) |git (grep|show) )/);
});

test('an execution that answers under another ID is not used as evidence', async (t) => {
  const execution = { id: '6b2b56727437cded1f2d7c9b', name: 'osaan-ui-e2e-75', result: { status: 'passed', startedAt: STARTED } };
  assert.doesNotMatch(await harness(t, { fake: cluster({ execution }) }).fail(SMOKE_503), /osaan-ui-e2e-75|passed/);
});

test('no credential reaches the report or the trial log, and the kept output is private', async (t) => {
  const { fail, trials, dir } = harness(t, { fake: cluster({ gateway: [EXPIRED, SCRIPT] }) });
  const report = await fail(SMOKE_503);
  assert.ok(!report.includes(SECRET) && !JSON.stringify(trials).includes(SECRET), report);
  const [log] = readdirSync(dir).filter((f) => f.endsWith('.log'));
  assert.ok(readFileSync(join(dir, log), 'utf8').includes(SMOKE_503));
  assert.equal(statSync(join(dir, log)).mode & 0o077, 0);
});

const never = () => new Promise(() => {});
const settle = async () => {
  for (let i = 0; i < 50; i++) await new Promise((resolve) => setImmediate(resolve));
};
const failingOps = (calls, undo = async () => calls.push('restored')) => ({
  pauseTriggers: async () => ({ names: [], resume: async () => {} }),
  checkClientAddress: async () => {},
  createWorkflowCopy: async (name) => ({ name: `${name}-local`, remove: undo }),
  runWorkflow: async () => false,
});

test('reads that never answer end at 10 s, and only then does restoration start', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { create } = harness(t, { fake: { runner: never, certificates: never } });
  const calls = [];
  const running = runClusterVerify({ apps: [], tests: true }, failingOps(calls), { log: () => {}, diagnostics: create() });
  await settle();
  t.mock.timers.tick(9_999);
  await settle();
  assert.deepEqual(calls, []);
  t.mock.timers.tick(1);
  const result = await running;
  assert.deepEqual(calls, ['restored']);
  assert.equal(result.error.message, 'workflow cluster-smoke-local failed');
  assert.match(result.diagnosis.join('\n'), /unchecked: /);
});

test('Ctrl-C during the reads ends them at once, restores, and reports the interrupt', async (t) => {
  let interrupted = false;
  const { create, trials } = harness(t, { fake: { runner: () => ((interrupted = true), never()), certificates: never }, interrupted: () => interrupted });
  const calls = [];
  const before = Date.now();
  const result = await runClusterVerify({ apps: [], tests: true }, failingOps(calls), { log: () => {}, interrupted: () => interrupted, diagnostics: create() });
  assert.ok(Date.now() - before < 5_000);
  assert.deepEqual(calls, ['restored']);
  assert.equal(result.interrupted, true);
  assert.deepEqual(trials, []);
});

test('a broken diagnostic and a failed restore hide neither the failure nor each other', async () => {
  const broken = { started() {}, passed() {}, output: {}, failed: async () => { throw new Error('diagnostics broke'); } };
  const undo = async () => { throw new Error('undo failed'); };
  const result = await runClusterVerify({ apps: [], tests: true }, failingOps([], undo), { log: () => {}, diagnostics: broken });
  assert.equal(result.ok, false);
  assert.equal(result.error.message, 'workflow cluster-smoke-local failed');
  assert.deepEqual(result.restoreErrors.map((e) => e.message), ['delete TestWorkflow cluster-smoke-local: undo failed']);
});

test('a pass on rerun confirms only a cause that is gone, and refutes one that is still there', async (t) => {
  for (const [result, broken, change] of [
    ['confirmed', { expired: ['osaan-dev/deploy/osaan-ui-dep'] }, { expired: [] }],
    ['wrong', { expired: ['osaan-dev/deploy/osaan-ui-dep'] }, {}],
    ['unconfirmed', { expired: ['osaan-dev/deploy/osaan-ui-dep', 'istio-system/deploy/istio-ingressgateway'] }, { expired: ['osaan-dev/deploy/osaan-ui-dep'] }],
    ['confirmed', { declared: 'keycloak' }, { namespaces: [namespace('osaan-dev', false)] }],
    ['wrong', { declared: 'keycloak' }, {}],
    ['confirmed', { gateway: [SCRIPT] }, { pods: [pod('istio-system', 'istio-ingressgateway-ddd-2')] }],
    ['unconfirmed', { gateway: [SCRIPT] }, { gateway: [] }],
    ['unconfirmed', {}, {}],
  ]) {
    let now = Date.parse('2026-12-23T10:05:00Z');
    const fake = cluster(broken);
    const { fail, pass, trials } = harness(t, { fake, now: () => now });
    await fail(SMOKE_503);
    now += 60_000;
    // The time runs from the first failure of the step, not from its last rerun.
    await fail(SMOKE_503);
    Object.assign(fake.state, change);
    now += 30_000;
    await pass('run cluster-smoke-local');
    assert.equal(trials.length, 2, 'another step ended the failure');
    await pass();
    const { id, ms, result: outcome } = trials.at(-1);
    assert.deepEqual([id.endsWith('.recovery'), ms, outcome], [true, 90_000, result], JSON.stringify([broken, change]));
    const calls = fake.calls.length;
    await pass();
    assert.equal(trials.length, 3, 'a recovery was recorded twice');
    assert.equal(fake.calls.length, calls, 'a healthy step read the cluster');
  }
});

// A manifest that declares the label in a form the reader misses would make a declared namespace look left over.
test('every manifest that puts a namespace in the mesh is read as doing so', async () => {
  const files = repositoryFiles(ROOT, 'argocd', 'environments').filter((f) => f.endsWith('.yaml'));
  const labelled = files.map((f) => readFileSync(join(ROOT, f), 'utf8')).filter((text) => /dataplane-mode: ambient/.test(text));
  assert.ok(labelled.length > 0);
  for (const text of labelled) assert.ok((await ambientNamespaces(text)).length > 0, text.slice(0, 200));
});

test('verify names the JVM failure, keeps the exit code and the output, and is silent once the step passes', async () => {
  const fixture = createFixture();
  const command = [process.execPath, 'scripts/verify.mjs', '--only', 'osaan-core'];
  const lines = () => fixture.trials().filter((l) => l.task === '10-13').map((l) => [l.id, l.result]);
  try {
    const failed = await fixture.start('A', command, { env: { STUB_MVNW_FAIL: 'Could not self-attach to current VM using external process' } }).done;
    assert.equal(failed.code, 1, failed.output);
    assert.match(failed.output, /FAIL {2}osaan-core/);
    assert.match(failed.output, /diagnosis: mockito-sandbox-attach \(cause Confirmed/);
    const kept = join(fixture.home, '.osaan', 'failed-steps');
    const [log] = readdirSync(kept).filter((f) => f.endsWith('.log'));
    assert.match(readFileSync(join(kept, log), 'utf8'), /Could not self-attach/);
    assert.ok(!fixture.calls('A').some((c) => c.includes('kubectl')), 'a local failure read the cluster');

    const unknown = await fixture.start('B', command, { env: { STUB_MVNW_FAIL: 'BUILD FAILURE' } }).done;
    assert.equal(unknown.code, 1);
    assert.match(unknown.output, /no known failure matches/);

    const passed = await fixture.start('C', command).done;
    assert.equal(passed.code, 0, passed.output);
    assert.doesNotMatch(passed.output, /diagnos|next check|failed step/);
    assert.deepEqual(lines(), [
      ['verify.mockito-sandbox-attach', 'supported'],
      ['verify.unknown', 'inconclusive'],
      ['verify.mockito-sandbox-attach.recovery', 'unconfirmed'],
    ]);
  } finally {
    await fixture.dispose();
  }
});

test('a step that leaves a process holding its output still ends', async () => {
  const { runTeed } = await import('./lib/step-output.mjs');
  const before = Date.now();
  const { status } = await runTeed('sh', ['-c', 'sleep 10 & exit 3']);
  assert.equal(status, 3);
  assert.ok(Date.now() - before < 8_000);
});
