#!/usr/bin/env node
// Rehearses a promotion on staging before its pull request is merged:
//   make staging-rehearsal BRANCH=release/v2026.12.3
// Staging reads environments/osaan-staging/release.yaml from `dev`, so the
// rehearsal points that read at the branch, the way a merge would, and then
// back at dev, the way a rollback would. Everything it changes is put back
// however the run ends.
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { REGISTRY_FILE, deployedApps } from './apps.mjs';
import {
  CONTEXT,
  ROOT_APP,
  disableAutoSync,
  getJson,
  isAutoSyncOn,
  kubectl,
  patch,
  pinnedKubeconfig,
  sh,
  triggerOps,
  waitFor,
} from './cluster-verify.mjs';
import { acquire } from './locks.mjs';
import { RELEASE_FILE, parseRelease } from './release.mjs';
import * as probes from './staging-probes.mjs';

const NAMESPACE = 'osaan-staging';
const APPSET = 'osaan-staging-apps';
const SMOKE = 'staging-smoke';
// Consumes the skill-deleted event.
const CONSUMER = 'competence-profile-service';
const DATABASE = 'osaan-db';
const FAILING = ['CrashLoopBackOff', 'ImagePullBackOff', 'ErrImagePull', 'CreateContainerConfigError', 'InvalidImageName'];
const ROLLOUT_SECONDS = 8 * 60;

class Interrupted extends Error {
  constructor() {
    super('interrupted');
  }
}

const sameVersions = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// `release` is { branch, base, previous, original, target }: the releases as
// parsed from release.yaml on the branch, on `base` (a branch standing in for
// dev, to rehearse a promotion no newer release exists for; `previous` is its
// release) and on dev (`original`, what staging runs when the run starts and
// ends). `ops` does everything that touches the
// cluster, so a test can make any one of them fail. Undos run in reverse
// whatever happens; a failing one does not stop the rest. What a failed undo
// or an interrupt leaves changed is in `stillChanged`, and a dump that could
// not be restored in `keptDump`.
export async function runRehearsal(release, ops, { log = console.log, interrupted = () => false } = {}) {
  const undo = [];
  const result = { ok: false, error: null, interrupted: false, restoreErrors: [], cleanupErrors: [], stillChanged: [], keptDump: null };
  // An interrupt is acted on before a step, never between its change and the
  // registering of its undo.
  const step = async (label, fn) => {
    if (interrupted()) throw new Interrupted();
    log(label);
    return fn();
  };
  const register = (what, restore, fix = 'run make cluster-reset') => undo.push({ what, restore, fix });
  const failedRestore = (what, fix, err) => {
    result.restoreErrors.push(new Error(`${what}: ${err.message}`, { cause: err }));
    result.stillChanged.push({ what, fix });
  };
  const problemsOf = async (label, check) => {
    const problems = await step(label, check);
    if (problems.length > 0) throw new Error(`${label}: ${problems.join('; ')}`);
  };
  const { previous, target } = release;
  const original = release.original ?? previous;
  let pausedTriggers = null;
  let markers = null;
  // Restoring the dump removes the marker data too.
  let dumpRestored = false;
  try {
    pausedTriggers = await step('pause the staging smoke triggers', () => ops.pauseTriggers());
    // Until it is back on, Argo CD would put the branch's pointer back to dev.
    register(`auto-sync of ${ROOT_APP}, which is off`, await step(`pause auto-sync of ${ROOT_APP}`, () => ops.disableAutoSync(ROOT_APP)));
    // Before the marker data, so that putting it back also removes that.
    const snapshot = await step('dump the database', () => ops.snapshotDatabase(original));
    undo.push({
      what: 'the database, which holds what the release migrated',
      fix: 'restore the dump, which is kept',
      keep: { file: snapshot.file, command: snapshot.restoreCommand },
      async restore() {
        // A passing run keeps what the release migrated: the previous release ran on it.
        if (result.ok) return;
        // A history that cannot be read counts as moved: the dump is of a healthy database.
        let moved = true;
        try {
          moved = !sameVersions(await ops.migrationVersions(original), snapshot.versions);
        } catch {}
        if (!moved) return;
        await snapshot.restore();
        dumpRestored = true;
      },
    });
    let before = snapshot.versions;
    if (release.base) {
      register(
        `staging's revision, which is ${release.base}`,
        await step(`point staging at ${release.base}, standing in for dev`, () => ops.pointStagingAt(release.base)),
      );
      await step(`wait for staging to run ${previous.version}`, () => ops.waitForRelease(previous));
      before = await step('read the baseline migration history', () => ops.migrationVersions(previous));
    }
    markers = await step(`write marker data and sign in, with ${previous.version} running`, () => ops.writeMarkers());

    // Puts staging back at what it read before this call: dev, or the base.
    const restoreRevision = await step(`point staging at ${release.branch}`, () => ops.pointStagingAt(release.branch));
    register(`staging's revision, which is ${release.branch}`, restoreRevision);
    const sent = await step('send a skill-deleted event once its consumer is down', () => ops.sendEventDuringUpdate(markers, release));
    log(`the consumer was ${sent.consumerDown ? 'seen down' : 'not seen down (its image did not change)'} when the event was sent`);
    await step(`wait for staging to run ${target.version}`, () => ops.waitForRelease(target));
    const after = await step('read the migration history', () => ops.migrationVersions(target));
    log(`migration history: ${JSON.stringify(after)}`);
    await problemsOf('check that the migrations applied to the data', () => ops.checkMigrations(before, after));
    await problemsOf('check that the marker data is intact', () => ops.checkData(markers));
    await problemsOf('check that the event sent during the update arrived', () => ops.checkEvent(markers));
    await problemsOf('check that the session survived', () => ops.checkSessions(markers));

    await step(`sync staging back to ${previous.version}`, () => restoreRevision());
    await step(`wait for staging to run ${previous.version} on the new schema`, () => ops.waitForRelease(previous));
    await problemsOf('check that rollback preserved the migration history', async () => {
      const rolledBack = await ops.migrationVersions(target);
      return ops.checkMigrations(after, rolledBack);
    });
    await problemsOf('check that the marker data is still readable', () => ops.checkData(markers));
    await problemsOf('check that the session still works', () => ops.checkSessions(markers));
    const passed = await step('run the staging smoke suite', () => ops.runSmoke());
    if (!passed) throw new Error(`the staging smoke suite failed on ${previous.version} after the rollback`);
    result.ok = true;
  } catch (err) {
    result.error = err;
    result.interrupted = err instanceof Interrupted || interrupted();
  }
  if (undo.length > 0) log('restore staging');
  for (const { what, restore, fix, keep } of undo.reverse()) {
    try {
      await restore();
    } catch (err) {
      failedRestore(what, fix, err);
      if (keep) result.keptDump = keep;
    }
  }
  const restored = result.restoreErrors.length === 0;
  if (restored && !result.interrupted && undo.length > 0) {
    log(`wait for staging to run ${original.version}`);
    try {
      await ops.waitForStaging(original);
    } catch (err) {
      failedRestore(`staging's rollout back to ${original.version}`, 'make cluster-status shows what is not yet Synced and Healthy', err);
    }
  }
  if (result.interrupted && restored && undo.length > 0) {
    result.stillChanged.push({
      what: `staging, which may still be rolling out ${original.version}`,
      fix: 'make cluster-status shows when it is Synced and Healthy',
    });
  }
  if (markers && !dumpRestored && (result.interrupted || result.restoreErrors.length > 0)) {
    result.stillChanged.push({
      what: 'the marker data this run wrote, which was not removed',
      fix: `delete the skills named rehearsal-${String(markers.runId).toLowerCase().replace(/[^a-z0-9-]/g, '')}-* in the admin UI, which removes the competences too`,
    });
  }
  if (markers && result.restoreErrors.length === 0 && !result.interrupted) {
    log('remove the marker data');
    try {
      await ops.removeMarkers(markers);
    } catch (err) {
      result.cleanupErrors.push(err);
    }
  }
  // Restoring staging's images is an image update too: the triggers stay off until it is done.
  if (pausedTriggers) {
    log('enable the staging smoke triggers');
    try {
      await pausedTriggers.resume();
    } catch (err) {
      failedRestore('the staging smoke TestTriggers, which are disabled', 'run make cluster-reset', err);
    }
  }
  result.ok = result.ok && result.restoreErrors.length === 0 && result.cleanupErrors.length === 0;
  return result;
}

// What the run left for its user to do, one line each.
export function problemLines(result) {
  const lines = [];
  if (result.error) lines.push(`FAIL: ${result.error.message}`);
  for (const err of result.restoreErrors) lines.push(`RESTORE FAILED: ${err.message}`);
  for (const err of result.cleanupErrors) lines.push(`CLEANUP FAILED: ${err.message}`);
  if (result.stillChanged.length > 0) {
    lines.push('Still changed:');
    for (const { what, fix } of result.stillChanged) lines.push(`  - ${what}: ${fix}`);
  }
  if (result.keptDump) lines.push(`The database dump is kept at ${result.keptDump.file}; restore it with:\n  ${result.keptDump.command}`);
  return lines;
}

const inStaging = (args, options) => kubectl(['-n', NAMESPACE, ...args], { capture: true, ...options });
const stagingJson = (...args) => JSON.parse(inStaging([...args, '-o', 'json']));

// Whether staging runs `release` on every app, or why not yet. A pod that
// cannot start on the release throws, so that a rollout that will not finish
// is not waited for.
export function rolloutPending({ deployments, pods }, { version, digests }) {
  const pending = [];
  for (const app of Object.keys(digests)) {
    const wanted = `:${version}@${digests[app]}`;
    const deployment = deployments.find((d) => d.metadata.name === `${app}-dep`);
    if (!deployment) {
      pending.push(`${app} has no Deployment`);
      continue;
    }
    const image = deployment.spec.template.spec.containers[0].image;
    if (!image.endsWith(wanted)) {
      pending.push(`${app} runs ${image.split(':').slice(1).join(':')}`);
      continue;
    }
    for (const pod of pods.filter((p) => p.metadata.labels?.app === app && p.spec.containers[0].image.endsWith(wanted))) {
      for (const status of pod.status.containerStatuses ?? []) {
        const reason = status.state?.waiting?.reason;
        // A pod that restarted long ago and is ready now is fine.
        if (!status.ready && (FAILING.includes(reason) || status.restartCount >= 3)) {
          throw new Error(`${app} cannot run ${version}: ${reason ?? `${status.restartCount} restarts`}`);
        }
      }
    }
    const { status, spec, metadata } = deployment;
    const want = spec.replicas ?? 1;
    const ready =
      status.observedGeneration >= metadata.generation &&
      [status.replicas, status.updatedReplicas, status.readyReplicas, status.availableReplicas].every((n) => n === want);
    if (!ready) pending.push(`${app} is not ready`);
  }
  return pending.length === 0 ? null : pending.join(', ');
}

function stagingRollout(release) {
  return rolloutPending({ deployments: stagingJson('get', 'deployments').items, pods: stagingJson('get', 'pods').items }, release);
}

function appsNotSynced() {
  const list = JSON.parse(kubectl(['-n', 'argocd', 'get', 'applications', '-o', 'json'], { capture: true }));
  return list.items
    .filter((a) => a.metadata.name.startsWith('staging-'))
    .filter((a) => a.status?.sync?.status !== 'Synced' || a.status?.health?.status !== 'Healthy')
    .map((a) => a.metadata.name);
}

function git(...args) {
  return sh('git', args, { capture: true });
}

// What dev and the branch each say staging runs. Reads nothing from the cluster.
export function readReleases(branch, base = null) {
  git('fetch', '--quiet', 'origin', ...new Set(['dev', branch, ...(base ? [base] : [])]));
  const read = (ref) => parseRelease(git('show', `origin/${ref}:${RELEASE_FILE}`));
  const original = read('dev');
  const previous = base ? read(base) : original;
  const target = read(branch);
  const versions = [...new Set([original.version, previous.version, target.version])];
  git('fetch', '--quiet', 'origin', ...versions.map((version) => `refs/tags/${version}:refs/tags/${version}`));
  const registries = new Map(versions.map((version) => [
    version, deployedApps(JSON.parse(git('show', `refs/tags/${version}:${REGISTRY_FILE}`))),
  ]));
  for (const release of [original, previous, target]) {
    release.services = registries.get(release.version)
      .filter(({ kind, name }) => kind === 'service' && Object.hasOwn(release.digests, name))
      .map(({ name }) => name).sort();
  }
  return { branch, base, original, previous, target };
}

function psql(sql) {
  const pod = JSON.parse(kubectl(['-n', NAMESPACE, 'get', 'cluster.postgresql.cnpg.io', DATABASE, '-o', 'json'], { capture: true })).status.currentPrimary;
  return { pod, out: inStaging(['exec', pod, '-c', 'postgres', '--', 'psql', '-U', 'postgres', '-d', DATABASE, '-v', 'ON_ERROR_STOP=1', '-tA', '-F', '|', '-c', sql]) };
}

// Each service's Flyway history as "version:success", in the order applied.
export function migrationVersions({ services }, read = (sql) => psql(sql).out) {
  if (services.length === 0) return {};
  const sql = services.map((app) => {
    if (!/^[a-z][a-z0-9-]*$/.test(app)) throw new Error(`Invalid service name: ${app}`);
    const table = `flyway_${app.replaceAll('-', '_')}`;
    return `select '${app}', coalesce(string_agg(coalesce(version, 'R ' || description) || ':' || success::text, ',' order by installed_rank), '') from ${table}`;
  }).join(' union all ');
  return Object.fromEntries(
    read(sql).trim().split('\n').map((line) => {
      const [app, history] = line.split('|');
      return [app, history === '' ? [] : history.split(',')];
    }),
  );
}

export function migrationProblems(before, after) {
  const problems = [];
  for (const [app, history] of Object.entries(after)) {
    const failed = history.filter((entry) => entry.endsWith(':false'));
    if (failed.length > 0) problems.push(`${app} has failed migrations: ${failed.join(', ')}`);
    const lost = (before[app] ?? []).filter((entry) => !history.includes(entry));
    if (lost.length > 0) problems.push(`${app} lost migrations from its history: ${lost.join(', ')}`);
  }
  return problems;
}

function snapshotDatabase(dir, release) {
  const { pod } = psql('select 1');
  const file = join(dir, 'database.dump');
  const fd = openSync(file, 'w', 0o600);
  try {
    const dump = spawnSync('kubectl', ['--context', CONTEXT, '-n', NAMESPACE, 'exec', pod, '-c', 'postgres', '--', 'pg_dump', '-U', 'postgres', '-Fc', DATABASE], {
      stdio: ['ignore', fd, 'pipe'],
      encoding: 'utf8',
    });
    if (dump.status !== 0) throw new Error(`pg_dump exited with ${dump.status}: ${dump.stderr.trim()}`);
  } finally {
    closeSync(fd);
  }
  const exec = ['--context', CONTEXT, '-n', NAMESPACE, 'exec', '-i', pod, '-c', 'postgres', '--'];
  const pgRestore = ['pg_restore', '-U', 'postgres', '--clean', '--if-exists', '--single-transaction', '-d', DATABASE];
  return {
    versions: migrationVersions(release),
    file,
    restoreCommand: `kubectl ${[...exec, ...pgRestore].join(' ')} < '${file}'`,
    // Whole database back, in one transaction. Owners and grants come from the dump.
    async restore() {
      const input = openSync(file, 'r');
      try {
        const restored = spawnSync('kubectl', [...exec, 'env', 'PGOPTIONS=-c lock_timeout=60000', ...pgRestore], {
          stdio: [input, 'pipe', 'pipe'],
          encoding: 'utf8',
        });
        if (restored.status !== 0) throw new Error(`pg_restore exited with ${restored.status}: ${restored.stderr.trim()}`);
      } finally {
        closeSync(input);
      }
      // A pod that crashed on the schema it found waits out a backoff of minutes.
      const stuck = stagingJson('get', 'pods').items.filter((p) => p.metadata.labels?.app && p.status.containerStatuses?.some((c) => !c.ready && c.restartCount > 0));
      for (const pod of stuck) inStaging(['delete', 'pod', pod.metadata.name, '--wait=false']);
    },
  };
}

const RABBITMQ = 'rabbitmq-server-0';

// The default user's credentials stay in the pod.
export function publishSkillDeleted(skillId) {
  const script = [
    "U=$(sed -n 's/^default_user *= *//p' /etc/rabbitmq/conf.d/11-default_user.conf)",
    "P=$(sed -n 's/^default_pass *= *//p' /etc/rabbitmq/conf.d/11-default_user.conf)",
    'rabbitmqadmin --non-interactive --username "$U" --password "$P" publish message --exchange skill.deleted.queue --routing-key skill.deleted --payload "$1" --properties \'{"content_type":"application/json"}\'',
  ].join('; ');
  return inStaging(['exec', RABBITMQ, '-c', 'rabbitmq', '--', 'sh', '-c', script, 'sh', JSON.stringify({ skillId })]);
}

function consumerIsDown() {
  const pods = stagingJson('get', 'pods', '-l', `app=${CONSUMER}`).items;
  return !pods.some((p) => !p.metadata.deletionTimestamp && p.status.conditions?.some((c) => c.type === 'Ready' && c.status === 'True'));
}

function stagingOps({ ca, runId, dir, log = console.log }) {
  const pinned = pinnedKubeconfig();
  const triggers = triggerOps({ runId, workflows: [SMOKE] });
  const releaseReady = (release) => waitFor(ROLLOUT_SECONDS, () => stagingRollout(release));
  return {
    pauseTriggers: () => triggers.pauseTriggers(),
    disableAutoSync,
    snapshotDatabase: async (release) => snapshotDatabase(dir, release),
    migrationVersions: async (release) => migrationVersions(release),
    writeMarkers: () => probes.writeMarkers(ca, runId),

    async pointStagingAt(revision) {
      const appset = getJson('applicationset', APPSET);
      const original = appset.spec.generators;
      const changed = structuredClone(original);
      const generator = changed.flatMap((g) => g.matrix?.generators ?? [g]).find((g) => g.git?.files?.some((f) => f.path === RELEASE_FILE));
      if (!generator) throw new Error(`${APPSET} has no generator reading ${RELEASE_FILE}`);
      generator.git.revision = revision;
      const restore = async () => patch('applicationset', APPSET, { spec: { generators: original } });
      try {
        patch('applicationset', APPSET, { spec: { generators: changed } });
      } catch (err) {
        await restore().catch(() => {});
        throw err;
      }
      return restore;
    },

    // Once the consumer is down, so that the broker holds the event until it is back.
    async sendEventDuringUpdate(markers, { previous, target }) {
      const restarts = previous.digests[CONSUMER] !== target.digests[CONSUMER];
      let consumerDown = false;
      if (restarts) {
        await waitFor(ROLLOUT_SECONDS, () => (consumerIsDown() ? null : `${CONSUMER} has not gone down`), 1000);
        consumerDown = true;
      }
      publishSkillDeleted(markers.skills.drop.id);
      return { consumerDown };
    },

    waitForRelease: async (release) => releaseReady(release),
    checkMigrations: async (before, after) => {
      const added = Object.entries(after).map(([app, h]) => [app, h.filter((e) => !(before[app] ?? []).includes(e))]).filter(([, h]) => h.length > 0);
      log(`migrations applied by the update: ${added.length === 0 ? 'none' : added.map(([app, h]) => `${app} ${h.join(', ')}`).join('; ')}`);
      return migrationProblems(before, after);
    },
    checkData: (markers) => probes.dataProblems(markers),
    async checkEvent(markers) {
      const arrived = await probes.eventArrived(markers, { sleep });
      return arrived ? [] : [`the competence in ${markers.skills.drop.name} is still there: the skill-deleted event was not processed`];
    },
    checkSessions: (markers) => probes.sessionProblems(markers),

    async runSmoke() {
      try {
        sh('testkube', ['run', 'testworkflow', SMOKE, '--watch'], { env: { KUBECONFIG: pinned.path() } });
        return true;
      } catch (err) {
        if (/is not installed/.test(err.message)) throw err;
        return false;
      }
    },

    async waitForStaging(release) {
      await releaseReady(release);
      await waitFor(5 * 60, () => {
        const not = appsNotSynced();
        return not.length === 0 ? null : `${not.join(', ')} not yet Synced and Healthy`;
      });
    },
    removeMarkers: (markers) => probes.removeMarkers(ca, markers),
    dispose: () => pinned.dispose(),
  };
}

// Before anything is changed: what the rehearsal needs to be true.
function preflight(release) {
  const refs = git('ls-remote', '--heads', 'origin', release.branch).trim();
  if (refs === '') throw new Error(`origin has no branch ${release.branch}: push it first`);
  if (JSON.stringify(release.previous) === JSON.stringify(release.target)) {
    throw new Error(`${release.branch} names what ${release.base ?? 'dev'} already names: nothing to rehearse`);
  }
  if (release.base) {
    const refs = git('ls-remote', '--heads', 'origin', release.base).trim();
    if (refs === '') throw new Error(`origin has no branch ${release.base}: push it first`);
  }
  if (!isAutoSyncOn(getJson('application', ROOT_APP))) {
    throw new Error(`auto-sync is already off for ${ROOT_APP}. Another run may be in progress; if not, run make cluster-reset`);
  }
  const not = appsNotSynced();
  if (not.length > 0) throw new Error(`staging is not Synced and Healthy: ${not.join(', ')}`);
  const pending = stagingRollout(release.original);
  if (pending) throw new Error(`staging does not run dev's ${release.original.version}: ${pending}`);
}

async function main(argv) {
  const lock = acquire({ command: 'staging-rehearsal', cluster: true });
  let restored = true;
  try {
    return await rehearse(argv, lock, (ok) => (restored = ok));
  } finally {
    lock.release({ restored });
  }
}

async function rehearse(argv, lock, setRestored) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i]?.replace(/^--/, '');
    if (!['branch', 'base'].includes(name) || !argv[i + 1] || argv[i + 1].startsWith('--')) {
      throw new Error('usage: staging-rehearsal.mjs [--branch <the promotion branch>] [--base <a branch standing in for dev>]');
    }
    options[name] = argv[i + 1];
  }
  const branch = options.branch ?? git('rev-parse', '--abbrev-ref', 'HEAD').trim();
  const release = readReleases(branch, options.base);
  console.log(`staging-rehearsal: ${release.previous.version} (${options.base ?? 'dev'}) -> ${release.target.version} (${branch})`);
  kubectl(['config', 'get-contexts', CONTEXT], { capture: true });
  preflight(release);

  let interrupted = false;
  const onSignal = (signal) => {
    if (!interrupted) console.error(`\nstaging-rehearsal: ${signal}; finishing the current step, then restoring staging`);
    interrupted = true;
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  const dir = mkdtempSync(join(tmpdir(), 'staging-rehearsal-'));
  const runId = `${new Date().toISOString().replace(/\D/g, '').slice(0, 12)}-${process.pid}`;
  const ca = Buffer.from(kubectl(['-n', 'testkube', 'get', 'configmap', 'osaan-ca', '-o', 'jsonpath={.data.ca\\.crt}'], { capture: true }));
  const log = (msg) => console.log(`\n=== staging-rehearsal: ${msg}`);
  const ops = stagingOps({ ca, runId, dir, log });
  const pauseTriggers = ops.pauseTriggers;
  // The first change a process that dies could not undo.
  ops.pauseTriggers = () => {
    lock.markChanged();
    return pauseTriggers();
  };
  let result;
  try {
    result = await runRehearsal(release, ops, { log, interrupted: () => interrupted });
  } finally {
    ops.dispose();
    // The dump is the only copy of the data a failed restore did not bring back.
    if (result && !result.keptDump) rmSync(dir, { recursive: true, force: true });
  }

  setRestored(result.restoreErrors.length === 0);

  console.log('\n=== staging-rehearsal summary');
  if (result.ok) console.log(`ok: ${release.target.version} upgraded, ${release.previous.version} rolled back on its schema, smoke passed, staging back on ${release.original.version}`);
  for (const line of problemLines(result)) console.error(line);
  if (result.interrupted) return 130;
  return result.ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`staging-rehearsal: ${err.message}`);
      process.exit(2);
    },
  );
}
