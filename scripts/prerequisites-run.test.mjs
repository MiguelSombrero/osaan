// The real commands in throwaway checkouts, with stand-ins for the tools and faults set per run
// (test-support/lock-stub.mjs): what each failed prerequisite stops, and before which step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFixture } from './test-support/lock-fixture.mjs';

const VERIFY = (...components) => [process.execPath, 'scripts/verify.mjs', '--only', components.join(',')];
const CLUSTER = (...apps) => [process.execPath, 'scripts/cluster-verify.mjs', '--only', apps.join(',')];

async function run(command, { fixture = createFixture(), env } = {}) {
  const result = await fixture.start('A', command, { env }).done;
  return { fixture, ...result, calls: fixture.calls('A').map((c) => c.slice(2)) };
}
const started = (calls, tool, word) => calls.some((c) => c.startsWith(`${tool} `) && (!word || c.includes(word)));
const ids = (fixture) => fixture.trials().map((t) => `${t.id}:${t.result}`);

test('verify with Docker down stops container tests before Maven starts, and the log says which probe stopped it', async () => {
  const { fixture, code, output, calls } = await run(VERIFY('employee-service'), { env: { STUB_DOCKER_VERSION: 'down' } });
  try {
    assert.equal(code, 2, output);
    assert.match(output, /verify: prerequisite failed \(docker\): the Docker daemon is not reachable\. Stops: verify employee-service \(container tests\)\. Next: Start Docker/);
    assert.ok(!started(calls, 'mvnw'), 'Maven started after the failed prerequisite');
    assert.deepEqual(ids(fixture), ['verify.tools:ok', 'verify.docker:stopped']);
    assert.ok(fixture.trials().every((t) => t.task === '10-12' && t.branch === 'fixture/branch'));
  } finally {
    await fixture.dispose();
  }
});

test('a missing tool, or one older than the repository pins, stops before the step that runs it', async () => {
  const bare = createFixture({ without: ['java'] });
  const missing = await run(VERIFY('osaan-core'), { fixture: bare });
  const old = await run(VERIFY('osaan-core'), { env: { STUB_JAVA: '21.0.1' } });
  try {
    assert.equal(missing.code, 2, missing.output);
    assert.match(missing.output, /java is not installed\. Stops: verify osaan-core\. Next: Install JDK/);
    assert.ok(!started(missing.calls, 'mvnw'));
    assert.equal(old.code, 2, old.output);
    assert.match(old.output, /java 21\.0\.1 is older than 25\. Stops: verify osaan-core/);
    assert.ok(!started(old.calls, 'mvnw'));
  } finally {
    await bare.dispose();
    await old.fixture.dispose();
  }
});

test('a check without containers never asks Docker, whether or not Docker is up', async () => {
  const { fixture, code, output, calls } = await run(VERIFY('osaan-core'), { env: { STUB_DOCKER_VERSION: 'down' } });
  try {
    assert.equal(code, 0, output);
    assert.ok(started(calls, 'mvnw'));
    assert.ok(!started(calls, 'docker'), 'an unrelated probe ran');
    assert.ok(!started(calls, 'kubectl'), 'an unrelated probe ran');
    assert.deepEqual(ids(fixture), ['verify.tools:ok']);
  } finally {
    await fixture.dispose();
  }
});

test('a daemon that never answers is unchecked within the deadline, warned about, and the run goes on', async () => {
  const before = Date.now();
  const { fixture, code, output, calls } = await run(VERIFY('employee-service'), { env: { STUB_DOCKER_VERSION: 'hang', OSAAN_PREREQUISITE_DEADLINE_MS: '1500' } });
  try {
    assert.equal(code, 0, output);
    assert.match(output, /verify: could not check \(docker\): docker did not answer within 1500 ms/);
    assert.ok(started(calls, 'mvnw'), 'the run did not go on');
    assert.deepEqual(ids(fixture), ['verify.tools:ok', 'verify.docker:unchecked']);
    assert.ok(Date.now() - before < 10_000, 'the hung probe held the run');
  } finally {
    await fixture.dispose();
  }
});

test('listing components, and a cluster verdict that needs no cluster, run no probe at all', async () => {
  const list = await run([...VERIFY('employee-service'), '--list'], { env: { STUB_DOCKER_VERSION: 'down' } });
  const clusterList = await run([...CLUSTER('osaan-ui'), '--list']);
  const quiet = createFixture();
  mkdirSync(join(quiet.root, 'microservices/employee-service/src'), { recursive: true });
  writeFileSync(join(quiet.root, 'microservices/employee-service/src/Changed.java'), 'class Changed {}');
  const noCluster = await run([process.execPath, 'scripts/cluster-verify.mjs'], { fixture: quiet });
  try {
    for (const result of [list, clusterList, noCluster]) {
      assert.equal(result.code, 0, result.output);
      assert.deepEqual(result.calls, [], 'a probe ran');
      assert.deepEqual(result.fixture.trials(), []);
    }
    assert.match(noCluster.output, /no cluster is needed/);
  } finally {
    await list.fixture.dispose();
    await clusterList.fixture.dispose();
    await quiet.dispose();
  }
});

test('low Docker disk stops a deployment at the stage that checks it, before anything is built', async () => {
  const { fixture, code, output, calls } = await run(CLUSTER('osaan-ui'), { env: { STUB_DF_FREE: '100' } });
  try {
    assert.notEqual(code, 0, output);
    assert.match(output, /Docker disk before building: 10\.00% free, 20% required/);
    assert.ok(!started(calls, 'docker', 'build'), 'an image was built on a full disk');
    assert.ok(ids(fixture).includes('cluster-verify.docker-disk:stopped'));
  } finally {
    await fixture.dispose();
  }
});

test('an expired certificate on a workload the selected app uses stops the run before it builds, pauses or deploys', async () => {
  const { fixture, code, output, calls } = await run(CLUSTER('osaan-ui'), { env: { STUB_EXPIRED: 'osaan-dev/osaan-ui' } });
  try {
    assert.equal(code, 2, output);
    assert.match(output, /prerequisite failed \(mesh-certificates\): osaan-dev\/deploy\/osaan-ui-dep: Istio workload certificate expired 2020-01-01.*Stops: deploy osaan-ui\. Next: Recreate it: kubectl --context k3d-osaan-dev -n osaan-dev rollout restart deploy\/osaan-ui-dep/);
    for (const change of ['build', 'image import', 'patch', 'apply']) assert.ok(!calls.some((c) => c.includes(` ${change}`)), `${change} started`);
    assert.ok(ids(fixture).includes('cluster-verify.mesh-certificates:stopped'));
  } finally {
    await fixture.dispose();
  }
});

test('an expired certificate on a workload the selected apps do not use, and an old failed workflow, only warn or change nothing', async () => {
  const unused = await run(CLUSTER('osaan-ui'), { env: { STUB_EXPIRED: 'osaan-dev/employee-service' } });
  const oldFailure = await run(CLUSTER('osaan-ui'), { env: { STUB_FAILED_RUN: '1' } });
  try {
    // The stand-in cluster has no TestTriggers, so the run itself fails further on; what counts is that it started.
    assert.notEqual(unused.code, 2, unused.output);
    assert.match(unused.output, /warning \(mesh-certificates\): osaan-dev\/deploy\/employee-service-dep: .*Not used by this run/);
    assert.ok(started(unused.calls, 'docker', 'build'), 'the run did not go on');
    assert.ok(unused.fixture.trials().some((t) => t.id === 'cluster-verify.mesh-certificates' && t.result === 'warned'));

    assert.notEqual(oldFailure.code, 2, oldFailure.output);
    assert.doesNotMatch(oldFailure.output, /prerequisite|could not check/);
    assert.ok(started(oldFailure.calls, 'docker', 'build'));
  } finally {
    await unused.fixture.dispose();
    await oldFailure.fixture.dispose();
  }
});

test('a trial log that cannot be created leaves the run as it would have been', async () => {
  const fixture = createFixture();
  // A file where the log's directory belongs.
  mkdirSync(join(fixture.home, '.osaan'), { recursive: true });
  writeFileSync(join(fixture.home, '.osaan', 'trial-log'), '');
  const blocked = await run(VERIFY('employee-service'), { fixture, env: { STUB_DOCKER_VERSION: 'down' } });
  const healthy = await run(VERIFY('osaan-core'), { fixture: createFixture() });
  const ok = await run(VERIFY('osaan-core'), { fixture });
  try {
    assert.equal(blocked.code, 2, blocked.output);
    assert.match(blocked.output, /the Docker daemon is not reachable/);
    assert.equal(ok.code, 0, ok.output);
    assert.equal(healthy.code, 0, healthy.output);
    assert.equal(ok.output, healthy.output);
  } finally {
    await fixture.dispose();
    await healthy.fixture.dispose();
  }
});
