import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENTS } from './verify.mjs';
import {
  diskVerdict,
  planCluster,
  planDoctor,
  planVerify,
  runPrerequisites,
  satisfiesNode,
  usedWorkloads,
} from './prerequisites.mjs';

const FLOORS = { nodeMajor: 26, javaMajor: 25, renovateRange: '^24.22.3 || ^26.13.1' };
const component = (name) => COMPONENTS.find((c) => c.name === name);
const probesOf = (plan) => plan.requests.map((r) => r.probe);
const toolsOf = (plan) => plan.requests.find((r) => r.probe === 'tools')?.tools.map((t) => t.name).sort() ?? [];

const done = (stdout = '', stderr = '') => ({ stdout, stderr });
const failed = (code) => Object.assign(new Error(`exit ${code}`), { code });

// A runner that answers per command and records every call, so a test can say what was not run.
function runnerOf(answers, calls = []) {
  const runner = async (cmd, args, { signal } = {}) => {
    calls.push([cmd, ...args].join(' '));
    const answer = answers[cmd.split('/').pop()];
    if (answer === 'hang') {
      return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    }
    if (answer === 'ignore-signal') return new Promise(() => {});
    if (answer instanceof Error) throw answer;
    if (answer === undefined) throw Object.assign(new Error(`spawn ${cmd} ENOENT`), { code: 'ENOENT' });
    return answer;
  };
  runner.calls = calls;
  return runner;
}
const GOOD = {
  node: done('v26.14.0\n'),
  java: done('', 'openjdk version "25.0.5.1" 2026-11-17 LTS\n'),
  docker: done('29.10.2\n'),
};
const options = (runner, extra = {}) => ({
  runner,
  which: () => true,
  deadlineMs: 500,
  record: () => true,
  print: () => {},
  branch: 'iteration-10/x',
  certificates: async () => ({ workloads: [], unchecked: [] }),
  ...extra,
});

test('the plan holds only the probes the selected work needs', () => {
  const needs = (names, extra) => planVerify(names.map(component), { floors: FLOORS, ...extra });
  assert.deepEqual(probesOf(needs(['scripts'])), ['tools']);
  assert.deepEqual(toolsOf(needs(['scripts'])), ['helm', 'kubectl', 'node', 'npm']);
  assert.deepEqual(toolsOf(needs(['maven-retry'])), ['java', 'node', 'npm']);
  assert.deepEqual(probesOf(needs(['admin-frontend', 'e2e'])), ['tools']);
  // Container tests: the four services, the admin backend and osaan-ui; osaan-core has none.
  assert.deepEqual(probesOf(needs(['employee-service'])), ['tools', 'docker']);
  assert.deepEqual(toolsOf(needs(['employee-service'])), ['java']);
  assert.deepEqual(probesOf(needs(['osaan-core'])), ['tools']);
  assert.deepEqual(probesOf(needs(['osaan-ui'])), ['tools', 'docker']);
  assert.deepEqual(probesOf(needs([])), []);
  // No probe of a verify run reads the cluster.
  for (const name of COMPONENTS.map((c) => c.name)) assert.ok(!probesOf(needs([name])).includes('mesh-certificates'), name);
});

test('only the renovate component gets the Node minor Renovate needs', () => {
  const nodeNeed = (names) => planVerify(names.map(component), { floors: FLOORS }).requests[0].tools.find((t) => t.name === 'node');
  assert.equal(nodeNeed(['renovate']).range, FLOORS.renovateRange);
  assert.equal(nodeNeed(['osaan-ui']).range, undefined);
  assert.equal(nodeNeed(['osaan-ui']).minMajor, 26);
});

test('a cluster run probes the cluster only for what it deploys and tests, and never the staged disk check', () => {
  const plan = (selection) => planCluster(selection, { floors: FLOORS });
  assert.deepEqual(probesOf(plan({ apps: [], tests: true })), ['tools', 'mesh-certificates']);
  assert.deepEqual(toolsOf(plan({ apps: [], tests: true })), ['istioctl', 'kubectl']);
  const ui = plan({ apps: ['osaan-ui'], tests: false });
  assert.deepEqual(probesOf(ui), ['tools', 'docker', 'mesh-certificates']);
  assert.deepEqual(toolsOf(ui), ['istioctl', 'k3d', 'kubectl']);
  assert.deepEqual(toolsOf(plan({ apps: ['employee-service'], tests: true })), ['istioctl', 'java', 'k3d', 'kubectl']);
  assert.ok(!probesOf(plan({ apps: ['osaan-ui'], tests: true })).includes('docker-disk'));
});

test('the doctor checks everything both commands could need, the disk included', () => {
  const plan = planDoctor({ floors: FLOORS });
  assert.deepEqual(probesOf(plan), ['tools', 'docker', 'docker-disk', 'mesh-certificates']);
  assert.deepEqual(toolsOf(plan), ['git', 'helm', 'istioctl', 'java', 'k3d', 'kubectl', 'node', 'npm']);
});

test('a missing tool, an old one and a missing optional one each name the step and what to do', async () => {
  const run = (answers, which) =>
    runPrerequisites(planVerify([component('employee-service'), component('renovate')], { floors: FLOORS }), options(runnerOf({ ...GOOD, ...answers }), { which }));
  const missingJava = await run({ java: undefined });
  const [stop] = missingJava.findings.filter((f) => f.severity === 'stop');
  assert.equal(missingJava.stopped, true);
  assert.equal(stop.probe, 'tools');
  assert.match(stop.observation, /java is not installed/);
  assert.match(stop.step, /verify employee-service/);
  assert.match(stop.next, /JDK 25/);

  const oldNode = await run({ node: done('v25.1.0\n') });
  assert.match(oldNode.findings.find((f) => f.severity === 'stop').observation, /node 25\.1\.0 is older than 26/);

  const noNpm = await run({}, (name) => name !== 'npm');
  assert.match(noNpm.findings.find((f) => f.severity === 'stop').observation, /npm is not installed/);

  // A Node that runs the UIs but not Renovate stops the renovate component alone.
  const oldMinor = await run({ node: done('v26.12.1\n') });
  const [minor] = oldMinor.findings.filter((f) => f.severity === 'stop');
  assert.match(minor.observation, /26\.12\.1.*\^26\.13\.1/);
  assert.match(minor.step, /verify renovate/);
  assert.equal((await run({ node: done('v26.13.1\n') })).stopped, false);

  const noIstioctl = await runPrerequisites(planCluster({ apps: [], tests: true }, { floors: FLOORS }), options(runnerOf(GOOD), { which: (n) => n !== 'istioctl' }));
  assert.equal(noIstioctl.stopped, false);
  assert.match(noIstioctl.findings[0].observation, /istioctl is not installed/);
  assert.equal(noIstioctl.findings[0].severity, 'warn');
});

test('an unreachable Docker daemon stops container tests; a daemon that does not answer in time is only unchecked', async () => {
  const plan = planVerify([component('osaan-ui')], { floors: FLOORS });
  const unreachable = await runPrerequisites(plan, options(runnerOf({ ...GOOD, docker: failed(1) })));
  const [stop] = unreachable.findings.filter((f) => f.severity === 'stop');
  assert.equal(stop.probe, 'docker');
  assert.match(stop.observation, /daemon is not reachable/);
  assert.match(stop.step, /verify osaan-ui/);
  assert.match(stop.next, /Start Docker/);

  const started = Date.now();
  for (const mode of ['hang', 'ignore-signal']) {
    const hung = await runPrerequisites(plan, options(runnerOf({ ...GOOD, docker: mode }), { deadlineMs: 80 }));
    assert.equal(hung.stopped, false, mode);
    const [warning] = hung.findings;
    assert.equal(warning.severity, 'warn');
    assert.equal(warning.unchecked, true);
    assert.match(warning.observation, /did not answer within 80 ms/);
    assert.equal(hung.probes.find((p) => p.probe === 'docker').result, 'unchecked');
  }
  assert.ok(Date.now() - started < 1000, 'a hung probe held the run past its deadline');
});

test('a hung probe delays only itself: the others finish and report', async () => {
  const plan = planVerify([component('osaan-ui')], { floors: FLOORS });
  const result = await runPrerequisites(plan, options(runnerOf({ ...GOOD, docker: 'hang', node: done('v25.0.0\n') }), { deadlineMs: 80 }));
  assert.equal(result.probes.find((p) => p.probe === 'tools').result, 'stopped');
  assert.equal(result.probes.find((p) => p.probe === 'docker').result, 'unchecked');
});

test('Docker disk below the threshold fails, with the stage named; unreadable output throws', () => {
  const df = (blocks, available) => `Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 ${blocks} 0 ${available} 1% /var/lib/kubelet\n`;
  assert.equal(diskVerdict(df(1000, 250), 'before building'), 25);
  assert.throws(() => diskVerdict(df(1000, 198), 'before importing'), /Docker disk before importing: 19\.80% free, 20% required/);
  assert.throws(() => diskVerdict('nonsense', 'before building'), /could not read Docker disk space before building/);
});

test('the workloads a run uses: each selected app, and the gateway and Keycloak when it uses the browser', () => {
  const uses = usedWorkloads({ apps: ['osaan-ui'], browser: false });
  assert.ok(uses('osaan-dev/deploy/osaan-ui-dep'));
  assert.ok(!uses('osaan-dev/deploy/employee-service-dep'));
  assert.ok(!uses('istio-system/deploy/istio-ingressgateway'));
  const browser = usedWorkloads({ apps: [], browser: true });
  assert.ok(browser('istio-system/deploy/istio-ingressgateway'));
  assert.ok(browser('keycloak/pod/osaan-keycloak-0'));
  assert.ok(!browser('osaan-dev/deploy/osaan-ui-dep'));
  assert.ok(!browser('keycloak/pod/keycloak-operator-7f8c5ff5b8-xq7bg'));
  const all = usedWorkloads({ all: true });
  assert.ok(all('osaan-dev/deploy/employee-service-dep') && all('keycloak/pod/osaan-keycloak-0'));
});

test('an expired certificate stops the run only on a workload the selected apps use; the rest warn', async () => {
  const expired = (...names) => async () => ({ workloads: names.map((name) => ({ name, expires: '2026-12-01T00:00:00Z', command: `kubectl restart ${name}` })), unchecked: [] });
  const run = (selection, certificates) => runPrerequisites(planCluster(selection, { floors: FLOORS }), options(runnerOf(GOOD), { certificates }));

  const used = await run({ apps: ['osaan-ui'], tests: false }, expired('osaan-dev/deploy/osaan-ui-dep'));
  const [stop] = used.findings;
  assert.equal(used.stopped, true);
  assert.equal(stop.severity, 'stop');
  assert.match(stop.observation, /osaan-dev\/deploy\/osaan-ui-dep.*expired 2026-12-01/);
  assert.match(stop.step, /deploy osaan-ui/);
  assert.match(stop.next, /kubectl restart osaan-dev\/deploy\/osaan-ui-dep/);

  const unused = await run({ apps: ['osaan-ui'], tests: false }, expired('osaan-dev/deploy/employee-service-dep', 'istio-system/deploy/istio-ingressgateway'));
  assert.equal(unused.stopped, false);
  assert.deepEqual(unused.findings.map((f) => f.severity), ['warn', 'warn']);

  // The same gateway certificate stops a run whose tests drive the browser through it.
  const browser = await run({ apps: ['osaan-ui'], tests: true }, expired('istio-system/deploy/istio-ingressgateway'));
  assert.equal(browser.stopped, true);
  assert.match(browser.findings[0].step, /Testkube e2e/);
});

test('a certificate check that could not run warns and lets the run continue', async () => {
  const plan = planCluster({ apps: ['osaan-ui'], tests: true }, { floors: FLOORS });
  const unchecked = await runPrerequisites(plan, options(runnerOf(GOOD), { certificates: async () => ({ workloads: [], unchecked: ['istio-system/ztunnel-x: istioctl failed'] }) }));
  assert.equal(unchecked.stopped, false);
  assert.equal(unchecked.findings[0].unchecked, true);
  const thrown = await runPrerequisites(plan, options(runnerOf(GOOD), { certificates: async () => { throw new Error('the cluster is down\nmore'); } }));
  assert.equal(thrown.stopped, false);
  assert.match(thrown.findings[0].observation, /the cluster is down/);
  assert.doesNotMatch(thrown.findings[0].observation, /more/);
});

test('each probe that fires adds one trial line with its time, characters shown and conclusion, and never output', async () => {
  const lines = [];
  const printed = [];
  const plan = planVerify([component('osaan-ui')], { floors: FLOORS });
  await runPrerequisites(plan, options(runnerOf({ ...GOOD, docker: failed(1) }), { record: (e) => lines.push(e), print: (t) => printed.push(t), command: 'verify' }));
  assert.deepEqual(lines.map((l) => [l.task, l.id, l.branch, l.result]), [
    ['10-12', 'verify.tools', 'iteration-10/x', 'ok'],
    ['10-12', 'verify.docker', 'iteration-10/x', 'stopped'],
  ]);
  assert.equal(lines[0].chars, 0);
  assert.equal(lines[1].chars, printed.join('').length);
  assert.ok(Number.isInteger(lines[0].ms) && lines[0].ms >= 0);
  for (const line of lines) assert.deepEqual(Object.keys(line).sort(), ['branch', 'chars', 'id', 'ms', 'result', 'task']);
});

test('a trial log that cannot be written, or that throws, changes nothing about the result', async () => {
  const plan = planVerify([component('osaan-ui')], { floors: FLOORS });
  const answers = { ...GOOD, docker: failed(1) };
  const baseline = await runPrerequisites(plan, options(runnerOf(answers)));
  for (const record of [() => false, () => { throw new Error('disk full'); }]) {
    const result = await runPrerequisites(plan, options(runnerOf(answers), { record }));
    assert.equal(result.stopped, baseline.stopped);
    assert.deepEqual(result.findings, baseline.findings);
  }
});

test('satisfiesNode reads the caret and at-least ranges Renovate declares, and says nothing about others', () => {
  const range = '^24.22.3 || ^26.13.1';
  assert.equal(satisfiesNode('26.13.1', range), true);
  assert.equal(satisfiesNode('26.14.0', range), true);
  assert.equal(satisfiesNode('24.23.0', range), true);
  assert.equal(satisfiesNode('26.12.1', range), false);
  assert.equal(satisfiesNode('25.5.0', range), false);
  assert.equal(satisfiesNode('27.0.0', range), false);
  assert.equal(satisfiesNode('26.1.0', '>=26.0.0'), true);
  assert.equal(satisfiesNode('26.1.0', '~26.1'), null);
});
