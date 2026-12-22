import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APP_NAMES as APP_NAMES, DEPLOYED_APPS as APPS, DEPLOYED_SERVICE_APPS as SERVICE_APPS, WORKFLOWS } from './apps.mjs';
import {
  buildCommands,
  clusterVerdict,
  deploymentImageOps,
  imageStorageOps,
  ROOT_APP,
  parseArgs,
  parseJsonStream,
  runClusterVerify,
  selectApps,
  trackingId,
  triggerOps,
  withTracking,
  workflowCopy,
} from './cluster-verify.mjs';

// The disk check logs a trial line; these tests must not add to the real log.
process.env.OSAAN_TRIAL_LOG = join(mkdtempSync(join(tmpdir(), 'cluster-verify-trials-')), 'trials.log');

const SERVICES = SERVICE_APPS.map((app) => app.name);

test('a change to the shared service Dockerfile selects every service', () => {
  assert.deepEqual(selectApps(['microservices/Dockerfile']).apps, SERVICES);
});

test('a change inside one service selects that service and the tests', () => {
  assert.deepEqual(selectApps(['microservices/employee-service/src/main/resources/application.yaml']), {
    apps: ['employee-service'],
    tests: true,
  });
});

test('a change to the shared Maven build or osaan-core selects every service', () => {
  for (const file of [
    'microservices/osaan-core/pom.xml',
    'microservices/pom.xml',
    'microservices/mvnw',
    'microservices/mvnw.cmd',
    'microservices/.mvn/wrapper/maven-wrapper.properties',
  ]) {
    assert.deepEqual(selectApps([file]).apps, SERVICES, file);
  }
});

test('each UI package selects its own app', () => {
  assert.deepEqual(selectApps(['ui/osaan-ui/src/app/page.tsx']).apps, ['osaan-ui']);
  assert.deepEqual(selectApps(['ui/osaan-admin-ui/frontend/src/App.tsx']).apps, ['osaan-admin-ui']);
  assert.deepEqual(selectApps(['ui/osaan-admin-ui/backend/src/index.js']).apps, ['osaan-admin-backend']);
});

test("an app's values file selects only that app", () => {
  assert.deepEqual(selectApps(['environments/osaan-dev/values/skill-catalog-service.yaml']).apps, [
    'skill-catalog-service',
  ]);
  assert.deepEqual(selectApps(['environments/osaan-dev/values/osaan-admin-backend.yaml']).apps, ['osaan-admin-backend']);
});

test("a change to a chart's templates or defaults selects every app on that chart", () => {
  assert.deepEqual(selectApps(['charts/osaan-app/templates/deployment.yaml']).apps, APP_NAMES);
  assert.deepEqual(selectApps(['environments/osaan-dev/app-defaults/java-service.yaml']).apps, SERVICES);
  assert.deepEqual(selectApps(['environments/osaan-dev/app-defaults/node-app.yaml']).apps, ['osaan-ui', 'osaan-admin-backend']);
});

test('a change to the e2e tests or the workflows runs the tests without deploying anything', () => {
  for (const file of [
    'e2e/tests/smoke/smoke.spec.ts',
    'e2e/tests/admin/admin-skills.spec.ts',
    'environments/osaan-dev/testkube/osaan-ui-e2e.yaml',
    'environments/osaan-dev/testkube/osaan-admin-ui-e2e.yaml',
  ]) {
    assert.deepEqual(selectApps([file]), { apps: [], tests: true }, file);
  }
});

test('a change nothing deploys selects nothing', () => {
  assert.deepEqual(selectApps(['docs/tasks/iteration-0.md', 'scripts/verify.mjs', 'environments/osaan-dev/gateway/osaan-route.yaml']), {
    apps: [],
    tests: false,
  });
});

test('a change inside one app, or its lockfile or pom.xml, needs no cluster', () => {
  for (const file of [
    'microservices/employee-service/src/main/java/fi/osaan/employee/Employee.java',
    'microservices/employee-service/pom.xml',
    'ui/osaan-ui/src/app/page.tsx',
    'ui/osaan-ui/package-lock.json',
    'ui/osaan-admin-ui/backend/package-lock.json',
  ]) {
    assert.equal(clusterVerdict([file]).needsCluster, false, file);
  }
});

test('files that deploy nothing do not make a one-app change need the cluster', () => {
  const verdict = clusterVerdict(['microservices/employee-service/src/A.java', 'docs/tasks/iteration-8.md', 'scripts/verify.mjs']);
  assert.equal(verdict.needsCluster, false);
  assert.match(verdict.reason, /employee-service/);
});

test('a chart, values, registry, ArgoCD, platform, gateway, realm, secret, Testkube or smoke test change needs the cluster', () => {
  for (const file of [
    'charts/osaan-app/templates/deployment.yaml',
    'environments/osaan-dev/values/employee-service.yaml',
    'apps.json',
    'argocd/apps/istio.yaml',
    'environments/osaan-dev/platform/mailpit.yaml',
    'environments/osaan-dev/gateway/osaan-route.yaml',
    'environments/osaan-dev/keycloak-realm/osaan-realm.yaml',
    'environments/osaan-dev/secrets/argocd-secret.enc.yaml',
    'environments/osaan-dev/testkube/osaan-ui-e2e.yaml',
    'e2e/tests/smoke/smoke.spec.ts',
    'e2e/playwright.smoke.config.ts',
  ]) {
    // Beside an app's code, so that only the path can decide.
    const verdict = clusterVerdict(['microservices/employee-service/src/A.java', file]);
    assert.equal(verdict.needsCluster, true, file);
    assert.ok(verdict.reason.includes(file), `${file}: ${verdict.reason}`);
  }
});

test('any Dockerfile needs the cluster, a base image change among them', () => {
  for (const file of ['microservices/Dockerfile', 'ui/osaan-ui/Dockerfile', 'ui/osaan-admin-ui/backend/Dockerfile']) {
    assert.equal(clusterVerdict([file]).needsCluster, true, file);
  }
});

test('code in several apps, osaan-core or the shared Maven build, and the browser specs beside it, need no cluster', () => {
  for (const files of [
    ['microservices/employee-service/src/A.java', 'microservices/skill-catalog-service/src/B.java'],
    ['ui/osaan-ui/src/a.ts', 'ui/osaan-admin-ui/frontend/src/b.ts'],
    ['microservices/osaan-core/src/main/java/A.java'],
    ['microservices/pom.xml'],
    ['ui/osaan-ui/src/a.ts', 'e2e/tests/osaan-ui.spec.ts'],
    ['e2e/tests/admin/admin-skills.spec.ts'],
    ['e2e/tests/support/sign-in.ts'],
  ]) {
    const verdict = clusterVerdict(files);
    assert.equal(verdict.needsCluster, false, `${files}: ${verdict.reason}`);
  }
});

test('a change that touches no app and no cluster path has nothing to verify', () => {
  assert.equal(clusterVerdict(['docs/tasks/iteration-8.md']).needsCluster, false);
});

test('apps come back in the declared order, each once', () => {
  const { apps } = selectApps([
    'ui/osaan-ui/src/a.ts',
    'microservices/employee-service/pom.xml',
    'ui/osaan-ui/src/b.ts',
    'environments/osaan-dev/values/employee-service.yaml',
  ]);
  assert.deepEqual(apps, ['employee-service', 'osaan-ui']);
});

test('parseArgs reads --only, --changed, --list and --reset', () => {
  assert.deepEqual(parseArgs([]), { only: null, changed: 'origin/dev', list: false, reset: false });
  assert.deepEqual(parseArgs(['--only', 'employee-service,osaan-ui']).only, ['employee-service', 'osaan-ui']);
  assert.deepEqual(parseArgs(['--changed', 'origin/main', '--list']), {
    only: null,
    changed: 'origin/main',
    list: true,
    reset: false,
  });
  assert.equal(parseArgs(['--reset']).reset, true);
});

test('parseArgs rejects an unknown app, an unknown flag and a missing value', () => {
  assert.throws(() => parseArgs(['--only', 'admin-frontend']), /unknown component "admin-frontend"/);
  assert.throws(() => parseArgs(['--fast']), /unknown argument "--fast"/);
  assert.throws(() => parseArgs(['--only']), /--only needs a value/);
});

// A cluster in memory: every app starts with auto-sync on, and every call is logged.
function fakeOps({ failOn = null, workflowFails = null, onCall = () => {}, imageReferences = new Map() } = {}) {
  const calls = [];
  const autoSync = new Map([ROOT_APP, ...APPS.map((a) => a.name)].map((n) => [n, true]));
  const ignored = new Set();
  const copies = new Set();
  const triggers = { paused: false };
  // What `k3d image import` put in the node and nothing has removed yet.
  const nodeImages = new Set();
  const call = (name, arg) => {
    calls.push(arg === undefined ? name : `${name} ${arg}`);
    onCall(name, arg);
    if (failOn === `${name} ${arg}` || failOn === name) throw new Error(`${name} failed`);
  };
  const ops = {
    pruneImages: async () => call('prune-images'),
    pauseTriggers: async () => {
      call('pause-triggers');
      triggers.paused = true;
      return {
        names: ['osaan-dev-deployment-trigger'],
        resume: async () => (calls.push('resume-triggers'), (triggers.paused = false)),
      };
    },
    waitForDevImages: async () => call('wait-for-dev-images'),
    imageReferences: async () => imageReferences,
    checkDisk: async () => call('check-disk'),
    build: async (app) => (call('build', app), `osaan-local/${app}:test`),
    importImages: async (images) => {
      // A failing import may have imported some images before it failed.
      images.forEach((image) => nodeImages.add(image));
      call('import', images.join(','));
    },
    removeNodeImages: async (images) => {
      call('remove-node-images', images.join(','));
      images.forEach((image) => nodeImages.delete(image));
    },
    disableAutoSync: async (name) => {
      call('disable-auto-sync', name);
      autoSync.set(name, false);
      return async () => (calls.push(`enable-auto-sync ${name}`), autoSync.set(name, true));
    },
    ignoreSyncPolicy: async (app) => {
      call('ignore-sync-policy', app);
      ignored.add(app);
      return async () => (calls.push(`unignore-sync-policy ${app}`), ignored.delete(app));
    },
    deploy: async (app, image) => call('deploy', `${app}=${image}`),
    waitForRollout: async (app) => call('rollout', app),
    createWorkflowCopy: async (name) => {
      call('create-workflow', name);
      copies.add(`${name}-local`);
      return { name: `${name}-local`, remove: async () => (calls.push(`delete-workflow ${name}-local`), copies.delete(`${name}-local`)) };
    },
    checkClientAddress: async () => call('check-client-address'),
    runWorkflow: async (name) => (call('run-workflow', name), name !== workflowFails),
    checkStillPaused: async (names) => {
      call('check-still-paused', names.join(','));
      const on = names.filter((n) => autoSync.get(n));
      if (on.length > 0) throw new Error(`auto-sync of ${on.join(', ')} was turned back on during the run`);
    },
    waitForSync: async (apps) => call('wait-for-sync', apps.join(',')),
  };
  return { ops, calls, autoSync, ignored, copies, triggers, nodeImages };
}

const quiet = { log: () => {} };

test('a run builds and imports, pauses, deploys, waits, tests, then restores in reverse', async () => {
  const { ops, calls } = fakeOps();
  const result = await runClusterVerify({ apps: ['employee-service', 'osaan-ui'], tests: true }, ops, quiet);
  assert.equal(result.ok, true);
  assert.deepEqual(calls, [
    'prune-images',
    'check-disk',
    'build employee-service',
    'build osaan-ui',
    'prune-images',
    'check-disk',
    'import osaan-local/employee-service:test,osaan-local/osaan-ui:test',
    'check-disk',
    'pause-triggers',
    `disable-auto-sync ${ROOT_APP}`,
    'ignore-sync-policy employee-service',
    'disable-auto-sync employee-service',
    'ignore-sync-policy osaan-ui',
    'disable-auto-sync osaan-ui',
    'deploy employee-service=osaan-local/employee-service:test',
    'deploy osaan-ui=osaan-local/osaan-ui:test',
    'rollout employee-service',
    'rollout osaan-ui',
    'check-client-address',
    'create-workflow cluster-smoke',
    'run-workflow cluster-smoke-local',
    'create-workflow osaan-ui-e2e',
    'run-workflow osaan-ui-e2e-local',
    'create-workflow osaan-admin-ui-e2e',
    'run-workflow osaan-admin-ui-e2e-local',
    `check-still-paused ${ROOT_APP},employee-service,osaan-ui`,
    'delete-workflow osaan-admin-ui-e2e-local',
    'delete-workflow osaan-ui-e2e-local',
    'delete-workflow cluster-smoke-local',
    'enable-auto-sync osaan-ui',
    'unignore-sync-policy osaan-ui',
    'enable-auto-sync employee-service',
    'unignore-sync-policy employee-service',
    `enable-auto-sync ${ROOT_APP}`,
    'wait-for-sync employee-service,osaan-ui',
    'wait-for-dev-images',
    'remove-node-images osaan-local/employee-service:test,osaan-local/osaan-ui:test',
    'resume-triggers',
  ]);
});

test('a run prunes old host tags and keeps its tags, active runs and unrelated images', async () => {
  const staleLegacy = 'osaan-local/employee-service:20261128010000';
  const stale = 'osaan-local/employee-service:cluster-verify-20261128020000000-999999999-deadbeef';
  const active = `osaan-local/skill-catalog-service:cluster-verify-20261128030000000-${process.pid}-deadbeef`;
  const previous = [
    'osaan-local/employee-service:20261128040000',
    'osaan-local/osaan-ui:20261128040000',
  ];
  const unrelated = [
    'osaan-local/employee-service:debug',
    'osaan-local/other:20261128010000',
    'other/employee-service:20261128010000',
  ];
  const runId = 'cluster-verify-20261128050000000-999999999-deadbeef';
  const current = `osaan-local/employee-service:${runId}`;
  const newer = 'osaan-local/osaan-ui:cluster-verify-20261128060000000-999999999-deadbeef';
  const tags = new Set([staleLegacy, stale, active, ...previous, ...unrelated]);
  const { ops } = fakeOps();
  const readings = [];
  const command = (cmd, args) => {
    if (cmd === 'ps') return `  ${process.pid} node scripts/cluster-verify.mjs --only employee-service\n`;
    assert.equal(cmd, 'docker');
    if (args[0] === 'exec' && args[2] === 'crictl') return;
    if (args[0] === 'exec') {
      assert.deepEqual(args.slice(1), ['k3d-osaan-dev-server-0', 'df', '-kP', '/var/lib/kubelet']);
      readings.push([...tags]);
      return 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 100000 79999 20000 80% /var/lib/kubelet\n';
    }
    if (args[1] === 'ls') return [...tags].reverse().join('\n');
    assert.deepEqual(args.slice(0, -1), ['image', 'rm', '--no-prune']);
    assert.ok(tags.delete(args.at(-1)));
  };
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, {
    ...ops,
    ...imageStorageOps({ runId, command }),
    build: () => {
      tags.add(current);
      tags.add(newer);
      return current;
    },
  }, quiet);
  assert.equal(result.ok, true, result.error?.message);
  assert.deepEqual(readings, [
    [active, ...previous, ...unrelated],
    [active, ...unrelated, current, newer],
    [active, ...unrelated, current, newer],
  ]);
});

test('cleanup leaves legacy tags alone while verification is running in an older worktree', () => {
  const { pruneImages } = imageStorageOps({
    runId: 'cluster-verify-20261128050000000-999999999-deadbeef',
    command(cmd, args) {
      if (cmd === 'ps') return '  123 node /other/worktree/scripts/cluster-verify.mjs --only employee-service\n';
      assert.deepEqual(args.slice(0, 2), ['image', 'ls']);
      return 'osaan-local/employee-service:20261128010000\nosaan-local/osaan-ui:20261128020000\n';
    },
  });
  pruneImages();
});

for (const [check, stage, expectedWork] of [
  [1, 'before building', []],
  [2, 'before importing', ['build']],
  // What it imported is removed again, as after any failed run.
  [3, 'before pausing ArgoCD auto-sync', ['build', 'import', 'remove']],
]) {
  test(`the CLI fails at ${stage} when Docker falls below 20% free`, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'cluster-verify-test-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const work = join(dir, 'work');
    writeFileSync(work, '');
    writeFileSync(join(dir, 'docker'), `#!/bin/sh
case "$1 $2 $3" in
  "exec k3d-osaan-dev-server-0 crictl") echo remove >> "$WORK" ;;
esac
case "$1 $2" in
  "image ls") exit 0 ;;
  "exec k3d-osaan-dev-server-0")
    if [ "$3" = crictl ]; then exit 0; fi
    check=$(cat "$CHECKS" 2>/dev/null || echo 0)
    check=$((check + 1))
    echo "$check" > "$CHECKS"
    available=200000
    if [ "$check" -eq "${check}" ]; then available=199999; fi
    echo "Filesystem 1024-blocks Used Available Capacity Mounted on"
    echo "/dev/vda1 1000000 800000 $available 80% /var/lib/kubelet"
    ;;
  build*) echo build >> "$WORK" ;;
  *) exit 3 ;;
esac
`, { mode: 0o755 });
    writeFileSync(join(dir, 'k3d'), '#!/bin/sh\necho import >> "$WORK"\n', { mode: 0o755 });
    writeFileSync(join(dir, 'kubectl'), `#!/bin/sh
case "$3" in
  config) exit 0 ;;
  -n)
    if [ "$5" = get ]; then
      echo '{"spec":{"syncPolicy":{"automated":{}}}}'
    else
      echo pause >> "$WORK"
      exit 3
    fi
    ;;
  *) exit 3 ;;
esac
`, { mode: 0o755 });
    const result = spawnSync(process.execPath, [
      fileURLToPath(new URL('./cluster-verify.mjs', import.meta.url)), '--only', 'osaan-ui',
    ], {
      encoding: 'utf8',
      timeout: 10_000,
      // CI skips the prerequisite check, which this stand-in Docker would fail; only the staged disk check is under test.
      env: { ...process.env, CI: '1', PATH: [dir, process.env.PATH].join(delimiter), CHECKS: join(dir, 'checks'), WORK: work, OSAAN_LOCK_DIR: join(dir, 'locks') },
    });
    assert.equal(result.status, 1, result.stderr);
    assert.ok(result.stderr.includes(stage), result.stderr);
    assert.match(result.stderr, /19\.99% free.*20% required/);
    assert.match(result.stderr, /free up space.*retry/i);
    assert.equal(readFileSync(join(dir, 'checks'), 'utf8').trim(), String(check));
    assert.deepEqual(readFileSync(work, 'utf8').trim().split('\n').filter(Boolean), expectedWork);
  });
}

test('the workflows run in the declared order: smoke first', () => {
  assert.deepEqual(WORKFLOWS, ['cluster-smoke', 'osaan-ui-e2e', 'osaan-admin-ui-e2e']);
});

test('a run of the admin apps runs the admin e2e workflow after the user UI one', async () => {
  const { ops, calls } = fakeOps();
  const apps = selectApps([
    'ui/osaan-admin-ui/frontend/src/App.tsx',
    'environments/osaan-dev/values/osaan-admin-backend.yaml',
  ]);
  assert.deepEqual(apps, { apps: ['osaan-admin-ui', 'osaan-admin-backend'], tests: true });
  const result = await runClusterVerify(apps, ops, quiet);
  assert.equal(result.ok, true);
  assert.deepEqual(
    calls.filter((c) => c.startsWith('run-workflow')),
    ['cluster-smoke', 'osaan-ui-e2e', 'osaan-admin-ui-e2e'].map((w) => `run-workflow ${w}-local`),
  );
});

test('a failing admin e2e workflow fails the run and restores auto-sync', async () => {
  const { ops, autoSync, triggers, copies } = fakeOps({ workflowFails: 'osaan-admin-ui-e2e-local' });
  const result = await runClusterVerify({ apps: ['osaan-admin-backend'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /osaan-admin-ui-e2e-local failed/);
  assert.ok([...autoSync.values()].every(Boolean));
  assert.equal(copies.size, 0);
  assert.equal(triggers.paused, false);
});

test('a tests-only run pauses triggers without touching apps', async () => {
  const { ops, calls } = fakeOps();
  const result = await runClusterVerify({ apps: [], tests: true }, ops, quiet);
  assert.equal(result.ok, true);
  assert.deepEqual(calls, [
    'pause-triggers',
    'check-client-address',
    'create-workflow cluster-smoke',
    'run-workflow cluster-smoke-local',
    'create-workflow osaan-ui-e2e',
    'run-workflow osaan-ui-e2e-local',
    'create-workflow osaan-admin-ui-e2e',
    'run-workflow osaan-admin-ui-e2e-local',
    'delete-workflow osaan-admin-ui-e2e-local',
    'delete-workflow osaan-ui-e2e-local',
    'delete-workflow cluster-smoke-local',
    'resume-triggers',
  ]);
});

test('a failed build stops before the cluster is touched', async () => {
  const { ops, calls } = fakeOps({ failOn: 'build osaan-ui' });
  const result = await runClusterVerify({ apps: ['employee-service', 'osaan-ui'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /build failed/);
  assert.deepEqual(calls, ['prune-images', 'check-disk', 'build employee-service', 'build osaan-ui']);
});

test('a successful run removes the images it imported from the node, once dev\'s images are back', async () => {
  const { ops, calls, nodeImages } = fakeOps();
  const result = await runClusterVerify({ apps: ['employee-service', 'osaan-ui'], tests: true }, ops, quiet);
  assert.equal(result.ok, true);
  assert.equal(nodeImages.size, 0, 'the node keeps none of them');
  const at = (call) => calls.findIndex((c) => c.startsWith(call));
  assert.ok(at('enable-auto-sync osaan-apps') < at('wait-for-dev-images'));
  assert.ok(at('wait-for-dev-images') < at('remove-node-images'), 'no pod runs them any more');
  assert.equal(calls.filter((c) => c.startsWith('remove-node-images')).length, 1);
});

for (const failOn of [
  'import',
  'check-still-paused',
  'deploy',
  'rollout',
  'create-workflow',
  'run-workflow cluster-smoke-local',
  'disable-auto-sync employee-service',
]) {
  test(`a run that fails at "${failOn}" still removes the images it imported`, async () => {
    const { ops, calls, nodeImages } = fakeOps({ failOn });
    const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
    assert.equal(result.ok, false);
    assert.equal(nodeImages.size, 0, 'the node keeps none of them');
    assert.ok(calls.includes('remove-node-images osaan-local/employee-service:test'));
  });
}

test('a failing workflow still removes the images it imported', async () => {
  const { ops, nodeImages } = fakeOps({ workflowFails: 'osaan-ui-e2e-local' });
  const result = await runClusterVerify({ apps: ['osaan-ui'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(nodeImages.size, 0);
});

test('an interrupted run removes the images it imported', async () => {
  let interrupted = false;
  const { ops, nodeImages } = fakeOps({ onCall: (name) => name === 'deploy' && (interrupted = true) });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, { ...quiet, interrupted: () => interrupted });
  assert.equal(result.interrupted, true);
  assert.equal(nodeImages.size, 0);
});

test('nothing is removed when nothing was imported: a failed build, a tests-only run', async () => {
  for (const [selection, failOn] of [[{ apps: ['employee-service'], tests: true }, 'build'], [{ apps: [], tests: true }, null]]) {
    const { ops, calls } = fakeOps({ failOn });
    await runClusterVerify(selection, ops, quiet);
    assert.ok(!calls.some((c) => c.startsWith('remove-node-images')), JSON.stringify(selection));
  }
});

test('a dev image timeout retains referenced images, removes unused ones, and names the triggers still paused', async () => {
  const image = 'osaan-local/employee-service:test';
  const { ops, calls, nodeImages, triggers } = fakeOps({
    imageReferences: new Map([[image, ['Deployment osaan-dev/employee-service-dep', 'Pod osaan-dev/employee-service-pod']]]),
  });
  ops.waitForDevImages = async () => { throw new Error('timed out: employee-service-dep still runs the local image'); };
  const result = await runClusterVerify({ apps: ['employee-service', 'osaan-ui'], tests: false }, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(result.error, null);
  assert.match(result.restoreErrors[0].message, /timed out: employee-service-dep/);
  assert.match(result.restoreErrors[1].message, /osaan-dev-deployment-trigger/);
  assert.match(result.cleanupErrors[0].message, /employee-service:test.*Pod osaan-dev\/employee-service-pod/);
  assert.deepEqual([...nodeImages], [image]);
  assert.ok(calls.includes('remove-node-images osaan-local/osaan-ui:test'));
  assert.equal(triggers.paused, true);
});

test('a live pod keeps its image after the deployment has returned to dev', async () => {
  const image = 'osaan-local/employee-service:test';
  const { ops, nodeImages, triggers } = fakeOps({
    imageReferences: new Map([[image, ['Pod osaan-dev/employee-service-pod']]]),
  });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: false }, ops, quiet);
  assert.equal(result.ok, false);
  assert.deepEqual([...nodeImages], [image]);
  assert.equal(triggers.paused, false);
});

test('an unreadable workload inventory keeps imported images but still resumes safe triggers', async () => {
  const { ops, nodeImages, triggers } = fakeOps();
  ops.imageReferences = async () => { throw new Error('connection refused'); };
  const result = await runClusterVerify({ apps: ['employee-service'], tests: false }, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.cleanupErrors[0].message, /osaan-local\/employee-service:test.*connection refused/);
  assert.deepEqual([...nodeImages], ['osaan-local/employee-service:test']);
  assert.equal(triggers.paused, false);
});

test('a removal that fails fails the run, with its own error, and the TestTriggers still run again', async () => {
  const { ops, triggers } = fakeOps({ failOn: 'remove-node-images' });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: false }, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(result.error, null, 'the verification itself passed');
  assert.deepEqual(result.restoreErrors, []);
  assert.match(result.cleanupErrors[0].message, /remove-node-images failed/);
  assert.equal(triggers.paused, false);
});

test('removing the images asks the node\'s containerd by the name k3d imported them under', () => {
  const calls = [];
  const { removeNodeImages } = imageStorageOps({
    runId: 'r',
    command: (cmd, args) => calls.push([cmd, ...args]),
  });
  removeNodeImages(['osaan-local/employee-service:run-1', 'osaan-local/osaan-ui:run-1']);
  assert.deepEqual(calls, [
    ['docker', 'exec', 'k3d-osaan-dev-server-0', 'crictl', 'rmi', 'docker.io/osaan-local/employee-service:run-1'],
    ['docker', 'exec', 'k3d-osaan-dev-server-0', 'crictl', 'rmi', 'docker.io/osaan-local/osaan-ui:run-1'],
  ]);
});

test('an image the node no longer has is fine; any other failure is reported after the rest are tried', () => {
  const tried = [];
  const command = (cmd, args) => {
    const image = args.at(-1);
    tried.push(image);
    if (image.endsWith('employee-service:run-1')) throw new Error('crictl rmi exited with 1: image "x" not found');
    if (image.endsWith('osaan-ui:run-1')) throw new Error('crictl rmi exited with 1: connection refused');
  };
  const { removeNodeImages } = imageStorageOps({ runId: 'r', command });
  assert.throws(
    () => removeNodeImages(['osaan-local/employee-service:run-1', 'osaan-local/osaan-ui:run-1', 'osaan-local/skill-catalog-service:run-1']),
    /osaan-ui:run-1.*connection refused/s,
  );
  assert.equal(tried.length, 3);
});

for (const failOn of ['deploy', 'rollout', 'create-workflow', 'disable-auto-sync employee-service']) {
  test(`auto-sync and TestTriggers are restored everywhere when "${failOn}" fails`, async () => {
    const { ops, autoSync, ignored, copies, triggers, calls } = fakeOps({ failOn });
    const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
    assert.equal(result.ok, false);
    assert.deepEqual(result.restoreErrors, []);
    assert.ok([...autoSync.values()].every(Boolean), 'every app has auto-sync on');
    assert.equal(ignored.size, 0, 'no ApplicationSet still ignores a sync policy');
    assert.equal(copies.size, 0, 'no workflow copy is left behind');
    assert.equal(triggers.paused, false, 'the TestTriggers run again');
    assert.equal(calls.at(-1), 'resume-triggers');
  });
}

// Whatever turns auto-sync back on during the run lets ArgoCD put dev's images
// back under the tests.
test('auto-sync turned back on during the tests fails the run', async () => {
  let cluster;
  cluster = fakeOps({
    onCall: (name, arg) => name === 'run-workflow' && arg === 'osaan-ui-e2e-local' && cluster.autoSync.set('osaan-ui', true),
  });
  const result = await runClusterVerify({ apps: ['osaan-ui'], tests: true }, cluster.ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /auto-sync of osaan-ui was turned back on/);
  assert.ok([...cluster.autoSync.values()].every(Boolean));
  assert.equal(cluster.triggers.paused, false);
});

test('a failing smoke workflow fails the run, skips e2e, and restores auto-sync', async () => {
  const { ops, calls, autoSync, triggers } = fakeOps({ workflowFails: 'cluster-smoke-local' });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /cluster-smoke-local failed/);
  assert.ok(!calls.includes('run-workflow osaan-ui-e2e-local'));
  assert.ok([...autoSync.values()].every(Boolean));
  assert.equal(triggers.paused, false);
});

test('an interrupt stops at the next step and still restores auto-sync', async () => {
  let interrupted = false;
  const { ops, calls, autoSync, triggers } = fakeOps({ onCall: (name) => name === 'deploy' && (interrupted = true) });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, {
    ...quiet,
    interrupted: () => interrupted,
  });
  assert.equal(result.ok, false);
  assert.equal(result.interrupted, true);
  assert.ok(!calls.includes('rollout employee-service'));
  assert.ok(calls.includes(`enable-auto-sync ${ROOT_APP}`));
  assert.ok(!calls.some((c) => c.startsWith('wait-for-sync')), 'no wait for ArgoCD after Ctrl-C');
  assert.ok([...autoSync.values()].every(Boolean));
  assert.equal(triggers.paused, false);
  // Dev's images coming back would start the workflows, so even then wait for them.
  assert.deepEqual(calls.slice(-3), ['wait-for-dev-images', 'remove-node-images osaan-local/employee-service:test', 'resume-triggers']);
});

test('a step that fails because Ctrl-C killed its command counts as interrupted', async () => {
  let interrupted = false;
  const { ops, autoSync } = fakeOps({
    failOn: 'rollout',
    onCall: (name) => name === 'rollout' && (interrupted = true),
  });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, {
    ...quiet,
    interrupted: () => interrupted,
  });
  assert.equal(result.interrupted, true);
  assert.ok([...autoSync.values()].every(Boolean));
});

test('a TestTrigger pause that fails stops the run before the cluster is deployed to', async () => {
  const { ops, calls } = fakeOps({ failOn: 'pause-triggers' });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.match(result.error.message, /pause-triggers failed/);
  assert.deepEqual(calls.slice(-2), ['pause-triggers', 'remove-node-images osaan-local/employee-service:test']);
});

test('an ArgoCD health timeout fails the run but still cleans up and resumes triggers when dev images are back', async () => {
  const { ops, calls, triggers, nodeImages } = fakeOps();
  ops.waitForSync = async () => { throw new Error('timed out: employee-service not yet Synced and Healthy'); };
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(result.error, null);
  assert.match(result.restoreErrors[0].message, /timed out: employee-service not yet Synced and Healthy/);
  assert.ok(calls.includes('wait-for-dev-images'));
  assert.equal(nodeImages.size, 0);
  assert.equal(triggers.paused, false);
});

test('a TestTrigger that cannot be resumed fails the run', async () => {
  const { ops, autoSync } = fakeOps();
  ops.pauseTriggers = async () => ({ names: ['osaan-dev-deployment-trigger'], resume: async () => { throw new Error('patch failed'); } });
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.deepEqual(result.restoreErrors.map((e) => e.message), ['patch failed']);
  assert.ok([...autoSync.values()].every(Boolean));
});

// kubectl for the TestTriggers of a cluster in memory.
function fakeKubectl({ disabled = [], failPatch = null } = {}) {
  const trigger = (name, event, testSelector) => ({
    metadata: { name },
    spec: { event, testSelector, ...(disabled.includes(name) ? { disabled: true } : {}) },
  });
  const triggers = [
    trigger('smoke-trigger-keycloak', 'deployment-image-update', { name: 'cluster-smoke' }),
    trigger('osaan-dev-deployment-trigger', 'deployment-image-update', { nameRegex: '^(cluster-smoke|osaan-ui-e2e|osaan-admin-ui-e2e)$' }),
    trigger('other-event', 'deployment-scale-update', { name: 'cluster-smoke' }),
    trigger('other-workflow', 'deployment-image-update', { name: 'something-else' }),
    trigger('other-regex', 'deployment-image-update', { nameRegex: '^something-else$' }),
  ];
  const patches = [];
  const command = (cmd, args) => {
    assert.equal(cmd, 'kubectl');
    assert.deepEqual(args.slice(0, 2), ['--context', 'k3d-osaan-dev']);
    const [, , verb, kind, name] = args.slice(2);
    if (verb === 'get' && kind === 'testtriggers.tests.testkube.io') return JSON.stringify({ items: triggers });
    assert.equal(verb, 'patch');
    if (name === failPatch) throw new Error(`cannot patch ${name}`);
    patches.push([name, JSON.parse(args.at(-1)).spec.disabled]);
    return '';
  };
  return { command, patches };
}

const noSettle = async () => {};

test('pausing disables the deployment-image-update triggers of every workflow, and resuming enables them', async () => {
  const { command, patches } = fakeKubectl();
  const { names, resume } = await triggerOps({ command, settle: noSettle }).pauseTriggers();
  assert.deepEqual(names, ['smoke-trigger-keycloak', 'osaan-dev-deployment-trigger']);
  assert.deepEqual(patches, names.map((name) => [name, true]));
  patches.length = 0;
  await resume();
  assert.deepEqual(patches, names.map((name) => [name, null]));
});

test('pausing refuses triggers another run or a killed one left disabled', async () => {
  const { command, patches } = fakeKubectl({ disabled: ['osaan-dev-deployment-trigger'] });
  await assert.rejects(
    triggerOps({ command, settle: noSettle }).pauseTriggers(),
    /osaan-dev-deployment-trigger.*make cluster-reset/,
  );
  assert.deepEqual(patches, []);
});

test('a pause that fails halfway enables the triggers it had disabled', async () => {
  const { command, patches } = fakeKubectl({ failPatch: 'osaan-dev-deployment-trigger' });
  await assert.rejects(triggerOps({ command, settle: noSettle }).pauseTriggers(), /cannot patch/);
  assert.deepEqual(patches, [['smoke-trigger-keycloak', true], ['smoke-trigger-keycloak', null]]);
});

test('cluster-reset puts every declared TestTrigger back to what dev declares', async () => {
  const { command, patches } = fakeKubectl();
  triggerOps({ command, settle: noSettle }).restoreDeclaredTriggers([
    { kind: 'TestTrigger', metadata: { name: 'a' }, spec: {} },
    { kind: 'TestTrigger', metadata: { name: 'b' }, spec: { disabled: true } },
    { kind: 'TestWorkflow', metadata: { name: 'c' }, spec: {} },
  ]);
  assert.deepEqual(patches, [['a', null], ['b', true]]);
});

const deployment = (image) => ({
  kind: 'Deployment',
  metadata: { name: 'osaan-ui-dep', namespace: 'osaan-dev' },
  spec: { template: { spec: { containers: [{ name: 'osaan-ui', image }] } } },
});

test("the deployment must give up its local image and, without ArgoCD's confirmation, match its original image", async () => {
  let live = deployment('docker.io/somerot/osaan-ui:dev');
  const command = (cmd, args) => {
    assert.equal(cmd, 'kubectl');
    assert.deepEqual(args, ['--context', 'k3d-osaan-dev', 'get', 'deployments', '--all-namespaces', '-o', 'json']);
    return JSON.stringify({ items: [live] });
  };
  const images = deploymentImageOps({ command, timeout: 0, interval: 1 });
  images.rememberDeployments([live]);
  live = deployment('osaan-local/osaan-ui:verify');
  await assert.rejects(images.waitForDevImages(true), /osaan-dev\/osaan-ui-dep.*not returned/);
  live = deployment('somerot/osaan-ui:new-dev');
  await assert.rejects(images.waitForDevImages(false), /osaan-dev\/osaan-ui-dep.*not returned/);
  await images.waitForDevImages(true);
  live = deployment('somerot/osaan-ui:dev');
  await images.waitForDevImages(false);
});

test('live deployments, active ReplicaSets and pods protect their images even with a registry prefix', async () => {
  const image = 'osaan-local/osaan-ui:verify';
  const local = deployment(image);
  const replicaSet = (name, replicas) => ({
    kind: 'ReplicaSet', metadata: { name, namespace: 'osaan-dev' }, spec: { ...local.spec, replicas },
  });
  const pod = (name, phase) => ({
    kind: 'Pod',
    metadata: { name, namespace: 'osaan-dev' },
    spec: { containers: [], initContainers: [{ name: 'init', image: `docker.io/${image}` }] },
    status: { phase },
  });
  const command = (cmd, args) => {
    assert.equal(cmd, 'kubectl');
    assert.deepEqual(args, ['--context', 'k3d-osaan-dev', 'get', 'deployments,replicasets,pods', '--all-namespaces', '-o', 'json']);
    return JSON.stringify({ items: [local, replicaSet('active', 1), replicaSet('old', 0), pod('pending', 'Pending'), pod('done', 'Succeeded')] });
  };
  const references = await deploymentImageOps({ command }).imageReferences([image]);
  assert.deepEqual(references.get(image), ['Deployment osaan-dev/osaan-ui-dep', 'ReplicaSet osaan-dev/active', 'Pod osaan-dev/pending']);
});

test('one failing restore step does not stop the others, and fails the run', async () => {
  const { ops, autoSync } = fakeOps();
  const disable = ops.disableAutoSync;
  ops.disableAutoSync = async (name) => {
    const undo = await disable(name);
    return name === 'employee-service'
      ? async () => {
          throw new Error('patch refused');
        }
      : undo;
  };
  const result = await runClusterVerify({ apps: ['employee-service'], tests: true }, ops, quiet);
  assert.equal(result.ok, false);
  assert.equal(result.error, null, 'the verification itself passed');
  assert.deepEqual(result.restoreErrors.map((e) => e.message), ['restore auto-sync of employee-service: patch refused']);
  assert.equal(autoSync.get(ROOT_APP), true, 'the root app was still restored');
});

test("trackingId follows ArgoCD's annotation format", () => {
  const deployment = { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'employee-service-dep', namespace: 'osaan-dev' } };
  const configMap = { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'employee-service-config' } };
  assert.equal(trackingId('employee-service', deployment), 'employee-service:apps/Deployment:osaan-dev/employee-service-dep');
  assert.equal(trackingId('employee-service', configMap), 'employee-service:/ConfigMap:osaan-dev/employee-service-config');
});

test('withTracking annotates every object and keeps its other annotations', () => {
  const objects = [
    { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'd', namespace: 'osaan-dev', annotations: { a: '1' } } },
    { apiVersion: 'v1', kind: 'Service', metadata: { name: 's', namespace: 'osaan-dev' } },
  ];
  const out = withTracking('osaan-ui', objects);
  assert.deepEqual(out[0].metadata.annotations, { a: '1', 'argocd.argoproj.io/tracking-id': 'osaan-ui:apps/Deployment:osaan-dev/d' });
  assert.equal(out[1].metadata.annotations['argocd.argoproj.io/tracking-id'], 'osaan-ui:/Service:osaan-dev/s');
  assert.equal(objects[0].metadata.annotations['argocd.argoproj.io/tracking-id'], undefined, 'input left unchanged');
});

test("workflowCopy runs the working tree's files in Chromium only, under its own name, untracked by ArgoCD", () => {
  const manifest = {
    apiVersion: 'testworkflows.testkube.io/v1',
    kind: 'TestWorkflow',
    metadata: {
      name: 'cluster-smoke',
      namespace: 'testkube',
      labels: { app: 'osaan', type: 'smoke' },
      annotations: { 'argocd.argoproj.io/tracking-id': 'argocd-testkube:testworkflows.testkube.io/TestWorkflow:testkube/cluster-smoke' },
    },
    spec: {
      content: { git: { uri: 'https://github.com/MiguelSombrero/osaan', revision: 'dev', paths: ['e2e'] } },
      container: {
        image: 'example.test/test-runner:1.0',
        workingDir: '/data/repo/e2e',
        env: [{ name: 'NODE_ENV', value: 'development' }],
      },
      steps: [{ name: 'Run smoke tests', shell: 'npx playwright test' }],
    },
  };
  const files = [{ path: 'e2e/package.json', content: '{}' }];
  const copy = workflowCopy(manifest, files);
  assert.deepEqual(copy.metadata, {
    name: 'cluster-smoke-local',
    namespace: 'testkube',
    labels: { app: 'osaan', type: 'smoke', 'app.kubernetes.io/managed-by': 'cluster-verify' },
  });
  assert.deepEqual(copy.spec.content, { files: [{ path: '/data/repo/e2e/package.json', content: '{}' }] });
  assert.deepEqual(copy.spec.container, {
    ...manifest.spec.container,
    env: [{ name: 'NODE_ENV', value: 'development' }, { name: 'E2E_CHROMIUM_ONLY', value: 'true' }],
  });
  assert.deepEqual(copy.spec.steps, manifest.spec.steps);
  assert.ok(manifest.spec.content.git && manifest.spec.container.env.length === 1, 'input left unchanged');
});

test('parseJsonStream reads the objects kubectl prints one after another, and a List', () => {
  const stream = '{\n  "kind": "Service",\n  "metadata": {"name": "a}{"}\n}\n{"kind": "Deployment", "note": "a \\" brace {"}\n';
  assert.deepEqual(parseJsonStream(stream).map((o) => o.kind), ['Service', 'Deployment']);
  assert.equal(parseJsonStream(stream)[0].metadata.name, 'a}{');
  assert.deepEqual(parseJsonStream('{"kind":"List","items":[{"kind":"A"},{"kind":"B"}]}').map((o) => o.kind), ['A', 'B']);
  assert.deepEqual(parseJsonStream('  \n'), []);
});

test('a service image is built with the wrapper and its reactor dependencies', () => {
  const app = APPS.find((a) => a.name === 'employee-service');
  assert.deepEqual(buildCommands(app, 'osaan-local/employee-service:t'), [
    [
      './mvnw',
      ['-B', '--no-transfer-progress', '-q', '-pl', 'employee-service', '-am', 'clean', 'package', '-DskipTests'],
      { cwd: 'microservices' },
    ],
    ['docker', ['build', '-f', 'microservices/Dockerfile', '-t', 'osaan-local/employee-service:t', 'microservices/employee-service']],
  ]);
});

test('a UI image is built by Docker alone', () => {
  const app = APPS.find((a) => a.name === 'osaan-admin-ui');
  assert.deepEqual(buildCommands(app, 'i'), [['docker', ['build', '-f', 'ui/osaan-admin-ui/frontend/Dockerfile', '-t', 'i', 'ui/osaan-admin-ui/frontend']]]);
});
