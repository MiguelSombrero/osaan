import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT_APP } from './cluster-verify.mjs';
import { DEPLOYED_APP_NAMES as APP_NAMES } from './apps.mjs';
import { migrationProblems, migrationVersions, problemLines, rolloutPending, runRehearsal } from './staging-rehearsal.mjs';

const release = {
  branch: 'release/v2026.12.3',
  previous: { version: 'v2026.12.2' },
  target: { version: 'v2026.12.3' },
};
const quiet = { log: () => {} };

// Staging as the rehearsal finds it: the previous release, its schema at 1 and
// everything on. Each op changes this the way the cluster would, and `fail`
// names the one that throws.
function fakeStaging({ fail = null, problems = {}, migrates = true, breaksPrevious = false, failRestore = null, interruptAfter = null } = {}) {
  const state = {
    running: 'previous',
    pointedAt: 'dev',
    schema: 1,
    autoSync: new Map([[ROOT_APP, true]]),
    triggersOn: true,
    markers: false,
    sessions: false,
    waited: [],
    interrupted: false,
  };
  const calls = [];
  // `interruptAfter` is the first call of an op: the signal arrives just after its change.
  const op = (name, fn = () => {}) => async (...args) => {
    calls.push(name);
    if (fail === name) throw new Error(`${name} failed`);
    const value = await fn(...args);
    if (interruptAfter === name && calls.filter((c) => c === name).length === 1) state.interrupted = true;
    return value;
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
      return {
        names: ['osaan-staging-deployment-trigger'],
        async resume() {
          calls.push('resume triggers');
          state.triggersOn = true;
        },
      };
    }),
    disableAutoSync: op('disableAutoSync', (app) => {
      state.autoSync.set(app, false);
      return undo('autosync', () => state.autoSync.set(app, true));
    }),
    snapshotDatabase: op('snapshotDatabase', () => ({
      versions: { employee: state.schema },
      file: '/tmp/rehearsal/database.dump',
      restoreCommand: 'pg_restore < /tmp/rehearsal/database.dump',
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

// A Ctrl-C that lands while a change is being made must not lose its undo.
for (const step of ['pauseTriggers', 'disableAutoSync', 'snapshotDatabase', 'writeMarkers', 'pointStagingAt', 'sendEventDuringUpdate', 'waitForRelease']) {
  test(`an interrupt just after ${step} changes staging puts it back`, async () => {
    const { ops, state } = fakeStaging({ interruptAfter: step });
    const result = await runRehearsal(release, ops, { ...quiet, interrupted: () => state.interrupted });
    assert.equal(result.ok, false);
    assert.equal(result.interrupted, true);
    assert.deepEqual(result.restoreErrors, []);
    assertRestored(state);
  });
}

test('an interrupt just after staging is pointed at the base puts it back to dev', async () => {
  const { ops, state } = fakeStaging({ interruptAfter: 'pointStagingAt' });
  const based = { ...release, base: 'throwaway/base', original: { version: 'v2026.12.2' } };
  const result = await runRehearsal(based, ops, { ...quiet, interrupted: () => state.interrupted });
  assert.equal(result.interrupted, true);
  assertRestored(state);
});

test('a restore that failed keeps the dump and names it with the command that restores it', async () => {
  const { ops } = fakeStaging({ fail: 'checkData', failRestore: 'database' });
  const result = await runRehearsal(release, ops, quiet);
  assert.deepEqual(result.keptDump, { file: '/tmp/rehearsal/database.dump', command: 'pg_restore < /tmp/rehearsal/database.dump' });
  const text = problemLines(result).join('\n');
  assert.match(text, /the database/);
  assert.match(text, /\/tmp\/rehearsal\/database\.dump/);
  assert.match(text, /pg_restore < /);
});

test('the dump is not kept when the run restored it, did not need it or passed', async () => {
  for (const options of [{ fail: 'checkData' }, { fail: 'checkData', migrates: false }, {}]) {
    const { ops } = fakeStaging(options);
    const result = await runRehearsal(release, ops, quiet);
    assert.equal(result.keptDump, null, JSON.stringify(options));
  }
});

test('the summary says what a failed restore left changed and how to put it back', async () => {
  for (const [failRestore, what] of [['autosync', /auto-sync/], ['revision', /revision/]]) {
    const { ops } = fakeStaging({ fail: 'checkData', failRestore });
    const text = problemLines(await runRehearsal(release, ops, quiet)).join('\n');
    assert.match(text, what, failRestore);
    assert.match(text, /make cluster-reset/, failRestore);
  }
  const triggers = fakeStaging({ fail: 'checkData' });
  const resume = triggers.ops.pauseTriggers;
  triggers.ops.pauseTriggers = async () => {
    const back = await resume();
    return {
      ...back,
      async resume() {
        await back.resume();
        throw new Error('enable failed');
      },
    };
  };
  const text = problemLines(await runRehearsal(release, triggers.ops, quiet)).join('\n');
  assert.match(text, /TestTriggers/);
});

test('an interrupted run says what its stop left behind, and a clean failure says nothing more', async () => {
  const interrupted = fakeStaging({ interruptAfter: 'writeMarkers' });
  const text = problemLines(await runRehearsal(release, interrupted.ops, { ...quiet, interrupted: () => interrupted.state.interrupted })).join('\n');
  assert.match(text, /marker data/);
  assert.match(text, /make cluster-status/);
  const failed = fakeStaging({ fail: 'checkData' });
  const lines = problemLines(await runRehearsal(release, failed.ops, quiet));
  assert.deepEqual(lines, ['FAIL: checkData failed']);
});

test('marker data is listed as left behind only while it is', async () => {
  // Interrupted after the migrations: restoring the dump removes the marker data.
  const migrated = fakeStaging({ interruptAfter: 'sendEventDuringUpdate' });
  const restoredDump = await runRehearsal(release, migrated.ops, { ...quiet, interrupted: () => migrated.state.interrupted });
  assert.doesNotMatch(problemLines(restoredDump).join('\n'), /marker data/);

  // A passing run that cannot roll back to dev keeps the marker data.
  const stuck = fakeStaging();
  stuck.ops.waitForStaging = async () => {
    throw new Error('not Synced');
  };
  const text = problemLines(await runRehearsal(release, stuck.ops, quiet)).join('\n');
  assert.match(text, /marker data/);
});

// What the waits for a rollout decide on,and what separates a slow rollout from one that cannot finish.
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

test('a rollout waits only for the apps the release names, not every app of dev', () => {
  const [left, ...named] = APP_NAMES;
  const release = { version, digests: Object.fromEntries(named.map((app) => [app, digests[app]])) };
  assert.equal(rolloutPending({ deployments: named.map((app) => deployment(app)), pods: [] }, release), null, `${left} is not in the release`);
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

test('migration history follows the rehearsed release when dev adds a service', () => {
  const previous = { services: ['employee-service'] };
  const target = { services: [...previous.services, 'project-service'] };
  const read = (sql) => {
    if (sql.includes('flyway_project_service')) throw new Error('relation flyway_project_service does not exist');
    return 'employee-service|1:true';
  };

  assert.deepEqual(migrationVersions(previous, read), { 'employee-service': ['1:true'] });
  assert.throws(() => migrationVersions(target, read), /flyway_project_service does not exist/);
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
