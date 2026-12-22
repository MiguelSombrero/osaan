// Real child processes in throwaway checkouts, with stand-ins for the build and the
// cluster tools (test-support/lock-fixture.mjs): the commands that must not overlap
// are started, held part-way and raced.
import { suite, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './preview.mjs';
import { createFixture } from './test-support/lock-fixture.mjs';

const CLUSTER = ['node', 'scripts/cluster-verify.mjs', '--only', 'osaan-ui'];
const MAVEN = ['node', 'scripts/verify.mjs', '--only', 'osaan-core'];
const lockFiles = (fixture) => (existsSync(fixture.locks) ? readdirSync(fixture.locks).sort() : []);

// Runs a command to its end, holding nothing.
async function finish(fixture, tag, command) {
  return fixture.start(tag, command).done;
}

// What a refused command says: the resource, the owner's command, branch and pid.
function assertNamesOwner(result, owner, { resource, command }) {
  assert.notEqual(result.code, 0, result.output);
  assert.match(result.output, resource, result.output);
  assert.match(result.output, new RegExp(`"${command}" on branch fixture/branch \\(pid ${owner.child.pid}\\)`), result.output);
}

// The commands that change the cluster, each racing the holder.
const RIVALS = [
  ['verify', CLUSTER],
  ['reset', ['node', 'scripts/cluster-verify.mjs', '--reset']],
  ['rehearsal', ['node', 'scripts/staging-rehearsal.mjs']],
  ['setup', ['make', 'setup-cluster']],
  ['delete', ['make', 'delete-cluster']],
];

async function assertOnlyOwnerChangesCluster(fixture, owner) {
  for (const [tag, command] of RIVALS) {
    const result = await finish(fixture, tag, command);
    assertNamesOwner(result, owner, { resource: /k3d cluster/, command: 'cluster-verify' });
    assert.deepEqual(fixture.calls(tag), [], `${tag} touched the cluster`);
  }
  // Read-only and skipped runs never needed the cluster.
  writeFileSync(join(fixture.root, 'unused.txt'), '');
  mkdirSync(join(fixture.root, 'ui/osaan-ui'), { recursive: true });
  writeFileSync(join(fixture.root, 'ui/osaan-ui/page.txt'), '');
  const plan = await finish(fixture, 'plan', ['node', 'scripts/cluster-verify.mjs', '--list']);
  assert.equal(plan.code, 0, plan.output);
  const skipped = await finish(fixture, 'skip', ['node', 'scripts/cluster-verify.mjs', '--changed', 'origin/dev']);
  assert.equal(skipped.code, 0, skipped.output);
  assert.match(skipped.output, /no cluster is needed/);
  assert.deepEqual(fixture.calls('skip'), []);
}

// Each test has its own checkouts and home, and mostly waits for its commands. The preview test
// stays outside: it sets a variable that every fixture's commands inherit.
suite('commands that race for a lock', { concurrency: 3 }, () => {
  test('a second build in a worktree cannot clean the jar the first is using, and another worktree builds beside it', async () => {
    const first = createFixture();
    const second = createFixture({ home: first.home });
    try {
      const owner = first.start('A', MAVEN, { hold: 'mvnw' });
      await first.reached('mvnw');
      assert.ok(existsSync(first.jar));

      // Every command that builds in this worktree is refused, and none starts Maven.
      writeFileSync(join(first.root, 'new.txt'), '');
      mkdirSync(join(first.root, 'microservices/employee-service/src/main/java/a'), { recursive: true });
      writeFileSync(join(first.root, 'microservices/employee-service/src/main/java/a/Changed.java'), 'class Changed {}');
      for (const [tag, command] of [
        ['B', ['make', 'build-services']],
        ['C', ['node', 'scripts/mutation.mjs']],
        ['D', ['node', 'scripts/cluster-verify.mjs', '--only', 'employee-service']],
      ]) {
        const result = await finish(first, tag, command);
        assertNamesOwner(result, owner, { resource: /Maven build of/, command: 'verify' });
        assert.deepEqual(first.calls(tag), [], `${tag} started something`);
      }
      assert.ok(existsSync(first.jar), 'the first build lost its jar');

      // Another worktree has its own Maven lock: both builds run at the same time.
      const other = second.start('E', MAVEN, { hold: 'mvnw' });
      await second.reached('mvnw');
      second.release('mvnw');
      assert.equal((await other.done).code, 0);

      first.release('mvnw');
      assert.equal((await owner.done).code, 0);
      assert.deepEqual(lockFiles(first), []);
      assert.equal((await finish(first, 'F', ['make', 'build-services'])).code, 0);
    } finally {
      await first.dispose();
      await second.dispose();
    }
  });

  test('only the run that holds the cluster changes it, before its import and during its restoration', async () => {
    const fixture = createFixture();
    try {
      const owner = fixture.start('owner', CLUSTER, { hold: 'import,restore' });
      await fixture.reached('import');
      await assertOnlyOwnerChangesCluster(fixture, owner);
      assert.ok(fixture.calls('owner').some((call) => call.includes('k3d image import')));

      fixture.release('import');
      await fixture.reached('restore');
      await assertOnlyOwnerChangesCluster(fixture, owner);

      fixture.release('restore');
      // The stand-in cluster has no TestTriggers, so the run fails; it restored what it changed.
      const result = await owner.done;
      assert.equal(result.code, 1, result.output);
      assert.deepEqual(lockFiles(fixture), []);
      assert.equal((await finish(fixture, 'next', CLUSTER)).code, 1);
      assert.ok(fixture.calls('next').some((call) => call.includes('k3d image import')), 'the next run could not start');
    } finally {
      await fixture.dispose();
    }
  });

  test('a command that succeeds, or an interrupted run that restored the cluster, leaves it free', async () => {
    const fixture = createFixture();
    try {
      const deleted = await finish(fixture, 'delete', ['make', 'delete-cluster']);
      assert.equal(deleted.code, 0, deleted.output);
      assert.ok(fixture.calls('delete').some((call) => call.includes('k3d cluster delete osaan-dev')));
      assert.deepEqual(lockFiles(fixture), []);

      const owner = fixture.start('owner', CLUSTER, { hold: 'import' });
      await fixture.reached('import');
      fixture.interrupt(owner);
      // The run fails or reports the interrupt, and restores what it changed either way.
      assert.ok([1, 130].includes((await owner.done).code));
      assert.deepEqual(lockFiles(fixture), []);
      await finish(fixture, 'next', CLUSTER);
      assert.ok(fixture.calls('next').some((call) => call.includes('k3d image import')));
    } finally {
      await fixture.dispose();
    }
  });

  test('a dead owner that changed nothing is replaced; one that left the cluster changed is recovered by reset alone', async () => {
    const fixture = createFixture();
    try {
      const unchanged = fixture.start('unchanged', CLUSTER, { hold: 'import' });
      await fixture.reached('import');
      unchanged.child.kill('SIGKILL');
      // The tool it was running holds the output open until it ends.
      fixture.release('import');
      await unchanged.done;
      await finish(fixture, 'after-unchanged', CLUSTER);
      assert.ok(fixture.calls('after-unchanged').some((call) => call.includes('k3d image import')), 'the cluster stayed claimed');

      const changed = fixture.start('changed', CLUSTER, { hold: 'restore' });
      await fixture.reached('restore');
      changed.child.kill('SIGKILL');
      fixture.release('restore');
      await changed.done;
      for (const [tag, command] of [['verify', CLUSTER], ['rehearsal', ['node', 'scripts/staging-rehearsal.mjs']]]) {
        const result = await finish(fixture, tag, command);
        assert.notEqual(result.code, 0, result.output);
        assert.match(result.output, new RegExp(`"cluster-verify" on branch fixture/branch \\(pid ${changed.child.pid}\\), which is no longer running`), result.output);
        assert.match(result.output, /make cluster-reset/);
        assert.deepEqual(fixture.calls(tag), []);
      }

      const reset = await finish(fixture, 'reset', ['make', 'cluster-reset']);
      assert.equal(reset.code, 0, reset.output);
      assert.ok(fixture.calls('reset').some((call) => call.includes('patch application osaan-apps')), 'reset restored nothing');
      assert.deepEqual(lockFiles(fixture), []);
      await finish(fixture, 'after-reset', CLUSTER);
      assert.ok(fixture.calls('after-reset').some((call) => call.includes('k3d image import')));
    } finally {
      await fixture.dispose();
    }
  });

  test('a command that needs the cluster and Maven leaves neither claimed when the other is busy', async () => {
    const both = ['node', 'scripts/cluster-verify.mjs', '--only', 'employee-service'];
    const cluster = createFixture();
    const maven = createFixture();
    try {
      const clusterOwner = cluster.start('owner', CLUSTER, { hold: 'import' });
      await cluster.reached('import');
      assertNamesOwner(await finish(cluster, 'both', both), clusterOwner, { resource: /k3d cluster/, command: 'cluster-verify' });
      assert.deepEqual(lockFiles(cluster), ['cluster.lock']);

      const mavenOwner = maven.start('owner', MAVEN, { hold: 'mvnw' });
      await maven.reached('mvnw');
      assertNamesOwner(await finish(maven, 'both', both), mavenOwner, { resource: /Maven build of/, command: 'verify' });
      assert.equal(lockFiles(maven).length, 1);
      assert.doesNotMatch(lockFiles(maven)[0], /^cluster/);
    } finally {
      await cluster.dispose();
      await maven.dispose();
    }
  });
});

test('a preview prepares its jars only when no other command builds in the checkout', async () => {
  const fixture = createFixture();
  const stateDir = join(fixture.home, 'preview');
  const calls = [];
  const plan = { root: fixture.root, ports: [], containers: [], prepare: [{ cmd: 'mvn', args: [] }], waits: [], processes: () => [] };
  const previous = process.env.OSAAN_LOCK_DIR;
  process.env.OSAAN_LOCK_DIR = fixture.locks;
  try {
    const owner = fixture.start('owner', MAVEN, { hold: 'mvnw' });
    await fixture.reached('mvnw');
    await assert.rejects(
      start({ plan, stateDir, run: async (...call) => (calls.push(call), { status: 0 }) }),
      new RegExp(`"verify" on branch fixture/branch \\(pid ${owner.child.pid}\\)`),
    );
    assert.deepEqual(calls, []);
  } finally {
    if (previous === undefined) delete process.env.OSAAN_LOCK_DIR;
    else process.env.OSAAN_LOCK_DIR = previous;
    await fixture.dispose();
  }
});
