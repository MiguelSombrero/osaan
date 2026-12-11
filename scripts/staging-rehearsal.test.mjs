import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT_APP } from './cluster-verify.mjs';
import { APP_NAMES } from './apps.mjs';
import { migrationProblems, rolloutPending, runRehearsal } from './staging-rehearsal.mjs';

const release = {
  branch: 'release/v2026.12.3',
  previous: { version: 'v2026.12.2' },
  target: { version: 'v2026.12.3' },
};
const quiet = { log: () => {} };

// Staging as the rehearsal finds it: the previous release, its schema at 1 and
// everything on. Each op changes this the way the cluster would, and `fail`
// names the one that throws.
function fakeStaging({ fail = null, problems = {}, migrates = true, breaksPrevious = false, failRestore = null } = {}) {
  const state = {
    running: 'previous',
    pointedAt: 'dev',
    schema: 1,
    autoSync: new Map([[ROOT_APP, true]]),
    triggersOn: true,
    markers: false,
    sessions: false,
    waited: [],
  };
  const calls = [];
  const op = (name, fn = () => {}) => async (...args) => {
    calls.push(name);
    if (fail === name) throw new Error(`${name} failed`);
    return fn(...args);
  };
  const undo = (name, fn) => async () => {
    calls.push(`undo ${name}`);
    if (failRestore === name) throw new Error(`undo ${name} failed`);
    fn();
  };
  const check = (name) => op(name, () => problems[name] ?? []);
  const ops = {
    pauseTriggers: op('pauseTriggers', () => {
      state.triggersOn = false;
      return async () => {
        calls.push('resume triggers');
        state.triggersOn = true;
      };
    }),
    disableAutoSync: op('disableAutoSync', (app) => {
      state.autoSync.set(app, false);
      return undo('autosync', () => state.autoSync.set(app, true));
    }),
    snapshotDatabase: op('snapshotDatabase', () => ({
      versions: { employee: state.schema },
      restore: undo('database', () => (state.schema = 1)),
    })),
    migrationVersions: op('migrationVersions', () => ({ employee: state.schema })),
    writeMarkers: op('writeMarkers', () => {
      state.markers = true;
      state.sessions = true;
      return { id: 'm' };
    }),
    pointStagingAt: op('pointStagingAt', (revision) => {
      const before = state.pointedAt;
      state.pointedAt = revision;
      if (revision === release.branch) {
        state.running = 'target';
        if (migrates) state.schema = 2;
      } else state.running = 'previous';
      return undo('revision', () => {
        state.pointedAt = before;
        state.running = before === release.branch ? 'target' : 'previous';
      });
    }),
    sendEventDuringUpdate: op('sendEventDuringUpdate', () => ({ consumerDown: true })),
    waitForRelease: op('waitForRelease', (which) => {
      state.waited.push(which);
      if (which === release.previous && breaksPrevious && state.schema === 2) {
        throw new Error('competence-profile-service did not become ready on schema 2');
      }
    }),
    checkMigrations: check('checkMigrations'),
    checkData: check('checkData'),
    checkEvent: check('checkEvent'),
    checkSessions: check('checkSessions'),
    runSmoke: op('runSmoke', () => problems.runSmoke ?? true),
    waitForStaging: op('waitForStaging'),
    removeMarkers: op('removeMarkers', () => (state.markers = false)),
  };
  return { ops, state, calls };
}

function assertRestored(state, { databaseBack = true } = {}) {
  assert.equal(state.autoSync.get(ROOT_APP), true, 'auto-sync of the root application is on');
  assert.equal(state.pointedAt, 'dev', 'staging reads dev again');
  assert.equal(state.running, 'previous', 'the previous release runs');
  assert.equal(state.triggersOn, true, 'the TestTriggers are enabled');
  if (databaseBack) assert.equal(state.schema, 1, 'the schema is the previous one');
}

test('a passing rehearsal moves staging to the branch, checks it, moves back and checks again', async () => {
  const { ops, state, calls } = fakeStaging();
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, true, String(result.error));
  assert.deepEqual(calls.slice(0, 7), [
    'pauseTriggers',
    'disableAutoSync',
    'snapshotDatabase',
    'writeMarkers',
    'pointStagingAt',
    'sendEventDuringUpdate',
    'waitForRelease',
  ]);
  assert.deepEqual(state.waited, [release.target, release.previous]);
  assert.ok(calls.indexOf('runSmoke') > calls.lastIndexOf('waitForRelease'), 'smoke runs after the way back');
  assert.equal(calls.filter((c) => c === 'checkSessions').length, 2, 'the session is checked after the update and after the way back');
  assert.ok(calls.indexOf('removeMarkers') < calls.indexOf('resume triggers'));
  assertRestored(state, { databaseBack: false });
  assert.equal(state.schema, 2, 'a passing run keeps the migration the release brings');
  assert.equal(state.markers, false, 'its own marker data is removed');
});

// The criterion: whichever step throws, staging ends on its own version with auto-sync on.
const STEPS = [
  'pauseTriggers',
  'disableAutoSync',
  'snapshotDatabase',
  'writeMarkers',
  'pointStagingAt',
  'sendEventDuringUpdate',
  'waitForRelease',
  'migrationVersions',
  'checkMigrations',
  'checkData',
  'checkEvent',
  'checkSessions',
  'runSmoke',
];

for (const step of STEPS) {
  test(`staging is restored when ${step} fails`, async () => {
    const { ops, state } = fakeStaging({ fail: step });
    const result = await runRehearsal(release, ops, quiet);
    assert.equal(result.ok, false);
    assert.match(result.error.message, new RegExp(step));
    assertRestored(state);
  });
}

test('staging is restored when the way back fails to roll out', async () => {
  const { ops, state } = fakeStaging();
  const waitForRelease = ops.waitForRelease;
  let calls = 0;
  ops.waitForRelease = async (which) => {
    if (++calls === 2) throw new Error('rollback did not roll out');
    return waitForRelease(which);
  };
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, false);
  assertRestored(state);
});

for (const check of ['checkMigrations', 'checkData', 'checkEvent', 'checkSessions']) {
  test(`a problem ${check} reports fails the run and restores staging`, async () => {
    const { ops, state } = fakeStaging({ problems: { [check]: [`${check} found something`] } });
    const result = await runRehearsal(release, ops, quiet);
    assert.equal(result.ok, false);
    assert.match(result.error.message, new RegExp(`${check} found something`));
    assertRestored(state);
  });
}

test('a failed smoke run on the way back fails the run and restores staging', async () => {
  const { ops, state } = fakeStaging({ problems: { runSmoke: false } });
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /smoke/);
  assertRestored(state);
});

test('a migration that breaks the previous release fails the run and puts the database back', async () => {
  const { ops, state, calls } = fakeStaging({ breaksPrevious: true });
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /did not become ready on schema 2/);
  assertRestored(state);
  assert.ok(calls.includes('undo database'));
});

test('the database is put back only when the schema moved', async () => {
  const { ops, state, calls } = fakeStaging({ migrates: false, fail: 'checkData' });
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, false);
  assert.ok(!calls.includes('undo database'), 'a restore would only lose what staging holds');
  assertRestored(state);
});

test('a restore that fails does not stop the others, and the run says so', async () => {
  for (const failRestore of ['autosync', 'revision', 'database']) {
    const { ops, state } = fakeStaging({ fail: 'checkData', failRestore });
    const result = await runRehearsal(release, ops, quiet);
    assert.equal(result.ok, false);
    assert.equal(result.restoreErrors.length, 1, failRestore);
    assert.equal(state.triggersOn, true, `${failRestore}: the TestTriggers are enabled`);
    if (failRestore !== 'autosync') assert.equal(state.autoSync.get(ROOT_APP), true);
    if (failRestore !== 'revision') assert.equal(state.pointedAt, 'dev');
    if (failRestore !== 'database') assert.equal(state.schema, 1);
  }
});

test('marker data that cannot be removed is reported, not hidden', async () => {
  const { ops, state } = fakeStaging({ fail: 'removeMarkers' });
  const result = await runRehearsal(release, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(result.cleanupErrors.length, 1);
  assertRestored(state, { databaseBack: false });
});

test('an interruption between steps restores staging', async () => {
  const { ops, state } = fakeStaging();
  let steps = 0;
  const result = await runRehearsal(release, ops, { log: () => steps++, interrupted: () => steps > 6 });
  assert.equal(result.ok, false);
  assert.equal(result.interrupted, true);
  assertRestored(state);
});

// What the waits for a rollout decide on, and what separates a slow rollout from one that cannot finish.
const digests = Object.fromEntries(APP_NAMES.map((app) => [app, `sha256:${app.length.toString(16).padStart(64, '0')}`]));
const version = 'v2026.12.3';
const deployment = (app, { image = `x/${app}:${version}@${digests[app]}`, ready = 1 } = {}) => ({
  metadata: { name: `${app}-dep`, generation: 2 },
  spec: { replicas: 1, template: { spec: { containers: [{ image }] } } },
  status: { observedGeneration: 2, replicas: 1, updatedReplicas: 1, readyReplicas: ready, availableReplicas: ready },
});
const pod = (app, status) => ({
  metadata: { labels: { app } },
  spec: { containers: [{ image: `x/${app}:${version}@${digests[app]}` }] },
  status: { containerStatuses: [status] },
});

test('a rollout is done when every app runs the release and is ready', () => {
  const all = APP_NAMES.map((app) => deployment(app));
  assert.equal(rolloutPending({ deployments: all, pods: [] }, { version, digests }), null);
  const old = [deployment(APP_NAMES[0], { image: `x/${APP_NAMES[0]}:v2026.12.2@sha256:${'0'.repeat(64)}` }), ...all.slice(1)];
  assert.match(rolloutPending({ deployments: old, pods: [] }, { version, digests }), new RegExp(`${APP_NAMES[0]} runs v2026.12.2`));
  const starting = [deployment(APP_NAMES[1], { ready: 0 }), ...all.filter((d) => d.metadata.name !== `${APP_NAMES[1]}-dep`)];
  assert.match(rolloutPending({ deployments: starting, pods: [] }, { version, digests }), new RegExp(`${APP_NAMES[1]} is not ready`));
});

test('a pod that cannot run the release ends the wait', () => {
  const all = APP_NAMES.map((app) => deployment(app, { ready: 0 }));
  const crashing = [pod(APP_NAMES[2], { ready: false, restartCount: 3, state: { waiting: { reason: 'CrashLoopBackOff' } } })];
  assert.throws(() => rolloutPending({ deployments: all, pods: crashing }, { version, digests }), new RegExp(`${APP_NAMES[2]} cannot run ${version}`));
  const slow = [pod(APP_NAMES[2], { ready: false, restartCount: 0, state: { running: {} } })];
  assert.ok(rolloutPending({ deployments: all, pods: slow }, { version, digests }));
  const healed = [pod(APP_NAMES[2], { ready: true, restartCount: 5, state: { running: {} } })];
  assert.ok(rolloutPending({ deployments: all, pods: healed }, { version, digests }), 'not ready yet, but not failing');
});

test('a failed migration or a lost history entry is a problem', () => {
  const before = { 'employee-service': ['1:true', '2:true'] };
  assert.deepEqual(migrationProblems(before, { 'employee-service': ['1:true', '2:true', '3:true'] }), []);
  assert.match(migrationProblems(before, { 'employee-service': ['1:true', '2:true', '3:false'] })[0], /failed migrations: 3:false/);
  assert.match(migrationProblems(before, { 'employee-service': ['1:true'] })[0], /lost migrations from its history: 2:true/);
});

test('with a base, staging first follows the base and every move is undone back to dev', async () => {
  const { ops, state, calls } = fakeStaging({ fail: 'checkData' });
  const based = { ...release, base: 'throwaway/base', original: { version: 'v2026.12.2' } };
  const result = await runRehearsal(based, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(calls.filter((c) => c === 'pointStagingAt').length, 2, 'the base, then the branch');
  assertRestored(state);
  const passing = fakeStaging();
  const passed = await runRehearsal(based, passing.ops, quiet);
  assert.equal(passed.ok, true, String(passed.error));
  assertRestored(passing.state, { databaseBack: false });
});
