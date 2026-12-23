#!/usr/bin/env node
// Deploys the working tree to k3d with local images and runs the Testkube
// workflows. Recovery keeps TestTriggers paused until dev images return.
import { randomBytes } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APPS as APPS, DEPLOYED_APP_NAMES as NAMES, REGISTRY_FILE, WORKFLOWS, appNamed, sourcePaths } from './apps.mjs';
import { verifyClientAddress } from './check-client-address.mjs';
import { commandDiagnostics } from './failure-diagnostics.mjs';
import { ROOT_APP, disableAutoSync, isAutoSyncOn, withTracking } from './lib/argocd.mjs';
import { parseSelection } from './lib/args.mjs';
import { CLUSTER, CONTEXT, NAMESPACE } from './lib/cluster.mjs';
import { repositoryFiles } from './lib/git.mjs';
import { getJson, kubectl, patch, pinnedKubeconfig, sh, toObjects, waitFor } from './lib/kubernetes.mjs';
import { deploymentImageOps, imageStorageOps } from './lib/local-images.mjs';
import { runMain } from './lib/main-script.mjs';
import { runTeed } from './lib/step-output.mjs';
import { triggerOps } from './lib/test-triggers.mjs';
import { undoableRun, watchInterrupts } from './lib/undoable-run.mjs';
import { acquire } from './locks.mjs';
import { planCluster, preflight } from './prerequisites.mjs';
import { changedFiles, installPackages } from './verify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Where Testkube mounts a workflow's git content.
const REPO_MOUNT = '/data/repo';
const MANAGED_BY = { 'app.kubernetes.io/managed-by': 'cluster-verify' };

const CHART = 'charts/osaan-app';
const ENVIRONMENT = 'environments/osaan-dev';
const TEST_PATHS = ['e2e/', ...WORKFLOWS.map((w) => `${ENVIRONMENT}/testkube/${w}.yaml`)];

function appsFor(file) {
  const values = file.match(new RegExp(`^${ENVIRONMENT}/values/(.+)\\.yaml$`));
  if (values) return APPS.filter((a) => a.name === values[1]);
  const defaults = file.match(new RegExp(`^${ENVIRONMENT}/app-defaults/(.+)\\.yaml$`));
  if (defaults) return APPS.filter((a) => a.defaults === defaults[1]);
  if (file === REGISTRY_FILE || file.startsWith(`${CHART}/`)) return APPS;
  return APPS.filter((a) => sourcePaths(a).some((p) => file.startsWith(p)));
}

export function selectApps(files) {
  const selected = new Set(files.flatMap((f) => appsFor(f).map((a) => a.name)));
  const apps = NAMES.filter((n) => selected.has(n));
  const tests = apps.length > 0 || files.some((f) => TEST_PATHS.some((p) => f === p || f.startsWith(p)));
  return { apps, tests };
}

// Only what a preview on localhost cannot show needs the cluster: deployed config, image
// definitions and the smoke tests of the gateway. Code, in any number of apps, and the
// browser specs run against `make preview` (e2e/README.md).
const CLUSTER_PATHS = ['environments/', 'argocd/', CHART + '/', 'e2e/tests/smoke', 'e2e/playwright.smoke', REGISTRY_FILE];

export function clusterVerdict(files) {
  const config = files.find((f) => CLUSTER_PATHS.some((p) => f.startsWith(p)) || APPS.some((a) => a.dockerfile === f));
  if (config) return { needsCluster: true, reason: `${config} is deployed configuration, an image definition or a smoke test` };
  const { apps, tests } = selectApps(files);
  if (apps.length > 0) return { needsCluster: false, reason: `the change lies in the source of ${apps.join(', ')}` };
  return { needsCluster: false, reason: tests ? 'only browser tests changed' : 'no app or cluster file changed' };
}

export const parseArgs = (argv) => parseSelection(argv, { names: NAMES, changed: 'origin/dev' });

// `ops` does everything that touches the cluster, so a test can make any one of them fail.
// `diagnostics` follows the steps (failure-diagnostics.mjs).
export async function runClusterVerify({ apps, tests }, ops, { log = console.log, interrupted = () => false, diagnostics = null } = {}) {
  const run = undoableRun({ log, interrupted });
  // `gateway`: the step's requests go through the gateway, so a failure is worth asking it about.
  let gatewayStep = false;
  const step = async (label, fn, { gateway = false } = {}) => {
    const value = await run.step(label, () => {
      gatewayStep = gateway;
      // An image tag names the run, not the step.
      diagnostics?.started(label.replace(/ with osaan-local\/.*$/, ''));
      return fn();
    });
    // A workflow that failed answers false.
    if (value !== false) await diagnostics?.passed();
    return value;
  };
  const register = (action, restore) => run.register({ action, restore });
  const result = { ok: false, error: null, interrupted: false, restoreErrors: [], cleanupErrors: [], diagnosis: null };
  const checkDisk = (stage) => step(`check Docker disk ${stage}`, () => ops.checkDisk(stage));
  let pausedTriggers = null;
  let deployAttempted = false;
  // Set before the import starts: a failing import may have left some behind.
  let imported = [];
  try {
    const images = {};
    if (apps.length > 0) {
      await step('remove old verification tags', ops.pruneImages);
      await checkDisk('before building');
      for (const app of apps) images[app] = await step(`build ${app}`, () => ops.build(app));
      // The previous run stayed available until the replacement images built.
      await step('remove superseded verification tags', ops.pruneImages);
      await checkDisk('before importing');
      imported = apps.map((a) => images[a]);
      await step('import images into k3d', () => ops.importImages(imported));
      await checkDisk('before pausing ArgoCD auto-sync');
    }
    // Also for a tests-only run: dev's workflows would run beside its copies.
    await step('disable the TestTriggers that run on image updates', async () => {
      pausedTriggers = await ops.pauseTriggers();
    });
    if (apps.length > 0) {
      await step(`pause auto-sync of ${ROOT_APP}`, async () => {
        register(`restore auto-sync of ${ROOT_APP}`, await ops.disableAutoSync(ROOT_APP));
      });
      for (const app of apps) {
        await step(`pause auto-sync of ${app}`, async () => {
          register(`restore ApplicationSet sync policy ownership of ${app}`, await ops.ignoreSyncPolicy(app));
          register(`restore auto-sync of ${app}`, await ops.disableAutoSync(app));
        });
      }
      for (const app of apps) {
        await step(`deploy ${app} with ${images[app]}`, () => {
          deployAttempted = true;
          return ops.deploy(app, images[app]);
        });
      }
      for (const app of apps) await step(`wait for ${app} to roll out`, () => ops.waitForRollout(app));
    }
    if (tests) {
      await step('check the client address through the gateway', ops.checkClientAddress, { gateway: true });
      for (const workflow of WORKFLOWS) {
        const copy = await step(`create ${workflow} with the working tree's e2e/`, async () => {
          const created = await ops.createWorkflowCopy(workflow);
          register(`delete TestWorkflow ${created.name}`, created.remove);
          return created;
        });
        const passed = await step(`run ${copy.name}`, () => ops.runWorkflow(copy.name), { gateway: true });
        if (!passed) throw new Error(`workflow ${copy.name} failed`);
      }
    }
    // A passing test says nothing about the branch if ArgoCD synced meanwhile.
    if (apps.length > 0) await step('check that auto-sync stayed off', () => ops.checkStillPaused([ROOT_APP, ...apps]));
    run.stopIfInterrupted();
    result.ok = true;
  } catch (err) {
    result.error = err;
    result.interrupted = run.stoppedBy(err);
    // Before anything is restored: the facts are the ones the failure saw.
    if (!result.interrupted && diagnostics) {
      result.diagnosis = await diagnostics.failed(err, { gateway: gatewayStep }).catch(() => null);
    }
  }
  if (run.hasChanges()) log('restore auto-sync and remove the workflow copies');
  await run.restore(({ action }, err) => result.restoreErrors.push(new Error(`${action}: ${err.message}`)));
  result.interrupted ||= interrupted();
  // After Ctrl-C, skip the full health wait but still check the images.
  let synced = false;
  if (deployAttempted && !result.interrupted) {
    log(`wait for ArgoCD to return ${apps.join(', ')} to dev`);
    try {
      await ops.waitForSync(apps);
      synced = true;
    } catch (err) {
      result.restoreErrors.push(err);
    }
  }
  let imagesRestored = !deployAttempted;
  if (deployAttempted) {
    log("wait for dev's images");
    try {
      await ops.waitForDevImages(synced);
      imagesRestored = true;
    } catch (err) {
      result.restoreErrors.push(err);
    }
  }
  if (imported.length > 0) {
    log('remove unused imported images from the k3d node');
    try {
      const references = deployAttempted
        ? await ops.imageReferences(imported).catch((err) => {
          throw new Error(`kept ${imported.join(', ')} because workload image references could not be checked: ${err.message}`);
        })
        : new Map();
      const unused = [];
      for (const image of imported) {
        const users = references.get(image);
        if (users) result.cleanupErrors.push(new Error(`kept ${image}, referenced by ${users.join(', ')}`));
        else unused.push(image);
      }
      if (unused.length > 0) await ops.removeNodeImages(unused);
    } catch (err) {
      result.cleanupErrors.push(err);
    }
  }
  if (pausedTriggers?.names.length > 0) {
    if (!imagesRestored) {
      result.restoreErrors.push(new Error(`TestTriggers still disabled until dev images are restored: ${pausedTriggers.names.join(', ')}`));
    } else {
      log('enable the TestTriggers');
      try {
        await pausedTriggers.resume();
      } catch (err) {
        result.restoreErrors.push(err);
      }
    }
  }
  result.interrupted ||= interrupted();
  result.ok = result.ok && !result.interrupted && result.restoreErrors.length === 0 && result.cleanupErrors.length === 0;
  return result;
}

// Fresh metadata, so ArgoCD neither tracks nor prunes the copy.
// e2e/playwright.config.ts reads E2E_CHROMIUM_ONLY; dev's runs keep every browser.
export function workflowCopy(manifest, files) {
  const copy = structuredClone(manifest);
  copy.metadata = {
    name: `${manifest.metadata.name}-local`,
    namespace: manifest.metadata.namespace ?? 'testkube',
    labels: { ...manifest.metadata.labels, ...MANAGED_BY },
  };
  const { git, ...content } = copy.spec.content ?? {};
  const inline = files.map((f) => ({ path: `${REPO_MOUNT}/${f.path}`, content: f.content }));
  copy.spec.content = { ...content, files: [...(content.files ?? []), ...inline] };
  const env = [...(copy.spec.container?.env ?? []), { name: 'E2E_CHROMIUM_ONLY', value: 'true' }];
  copy.spec.container = { ...copy.spec.container, env };
  return copy;
}

// The image must hold only the working tree: `clean` drops classes another
// branch's build left in target/, which Spring would load as well.
export function buildCommands(app, image) {
  const commands = [];
  if (app.kind === 'service') {
    commands.push([
      './mvnw',
      ['-B', '--no-transfer-progress', '-q', '-pl', app.name, '-am', 'clean', 'package', '-DskipTests'],
      { cwd: 'microservices' },
    ]);
  }
  commands.push(['docker', ['build', '-f', app.dockerfile, '-t', image, app.source]]);
  return commands;
}

function e2eFiles() {
  const paths = repositoryFiles(ROOT, 'e2e').filter((p) => statSync(join(ROOT, p)).isFile());
  const files = paths.sort().map((path) => {
    const bytes = readFileSync(join(ROOT, path));
    if (bytes.includes(0)) throw new Error(`${path} is binary; a workflow copy can only carry text files`);
    return { path, content: bytes.toString('utf8') };
  });
  const size = files.reduce((n, f) => n + Buffer.byteLength(f.content), 0);
  if (size > 1024 * 1024) throw new Error(`e2e/ is ${Math.round(size / 1024)} KiB; a workflow copy holds at most 1 MiB`);
  return files;
}

function clusterOps({ runId, output }) {
  const deployments = new Map();
  const pinned = pinnedKubeconfig();
  const images = deploymentImageOps();
  // A command whose output is shown, and kept for the diagnosis of a failure.
  const show = async (cmd, args, { cwd = '.', env, input } = {}) => {
    console.log(`$ ${cwd === '.' ? '' : `cd ${cwd} && `}${[cmd, ...args].join(' ')}`);
    const { status, signal, error } = await runTeed(cmd, args, { cwd: join(ROOT, cwd), env: { ...process.env, ...env }, input, output });
    if (error) throw new Error(error.code === 'ENOENT' ? `${cmd} is not installed` : error.message);
    if (status !== 0) throw new Error(`${[cmd, ...args].slice(0, 5).join(' ')} exited with ${status ?? signal}`);
  };
  const showKubectl = (args, options) => show('kubectl', ['--context', CONTEXT, ...args], options);

  return {
    ...imageStorageOps({ runId }),
    ...triggerOps(),
    ...images,
    async build(name) {
      const image = `osaan-local/${name}:${runId}`;
      for (const [cmd, args, options] of buildCommands(appNamed(name), image)) await show(cmd, args, options);
      return image;
    },

    async importImages(images) {
      await show('k3d', ['image', 'import', '--cluster', CLUSTER, ...images]);
    },

    disableAutoSync,

    async ignoreSyncPolicy(name) {
      const owner = getJson('application', name).metadata.ownerReferences?.find((r) => r.kind === 'ApplicationSet');
      if (!owner) return async () => {};
      const saved = getJson('applicationset', owner.name).spec.ignoreApplicationDifferences ?? null;
      const ignore = [...(saved ?? []), { name, jsonPointers: ['/spec/syncPolicy'] }];
      patch('applicationset', owner.name, { spec: { ignoreApplicationDifferences: ignore } });
      return async () => patch('applicationset', owner.name, { spec: { ignoreApplicationDifferences: saved } });
    },

    // Whatever turns auto-sync back on lets ArgoCD put dev's images back.
    async checkStillPaused(names) {
      const on = names.filter((name) => isAutoSyncOn(getJson('application', name)));
      if (on.length > 0) {
        throw new Error(`auto-sync of ${on.join(', ')} was turned back on during the run, so ArgoCD may have replaced the local images; run it again`);
      }
    },

    async deploy(name, image) {
      const at = image.lastIndexOf(':');
      const { valueFiles } = await import('./render-chart.mjs');
      const yaml = sh(
        'helm',
        [
          'template', name, CHART,
          '--namespace', NAMESPACE,
          ...valueFiles(name).flatMap((file) => ['-f', relative(ROOT, file)]),
          '--set-string', `image.repository=${image.slice(0, at)}`,
          '--set-string', `image.tag=${image.slice(at + 1)}`,
          '--set-string', 'image.pullPolicy=IfNotPresent',
        ],
        { capture: true },
      );
      const objects = withTracking(name, toObjects(yaml, NAMESPACE));
      const appDeployments = objects.filter((o) => o.kind === 'Deployment');
      images.rememberDeployments(appDeployments);
      await showKubectl(['apply', '-f', '-'], { input: JSON.stringify({ apiVersion: 'v1', kind: 'List', items: objects }) });
      deployments.set(
        name,
        appDeployments.map((o) => ({ namespace: o.metadata.namespace ?? NAMESPACE, name: o.metadata.name })),
      );
    },

    async waitForRollout(name) {
      for (const d of deployments.get(name) ?? []) {
        await showKubectl(['-n', d.namespace, 'rollout', 'status', `deployment/${d.name}`, '--timeout=5m']);
      }
    },

    async createWorkflowCopy(name) {
      const [manifest] = toObjects(readFileSync(join(ROOT, `${ENVIRONMENT}/testkube/${name}.yaml`), 'utf8'));
      const copy = workflowCopy(manifest, e2eFiles());
      await showKubectl(['apply', '-f', '-'], { input: JSON.stringify(copy) });
      const { name: copyName, namespace } = copy.metadata;
      return {
        name: copyName,
        remove: async () => kubectl(['-n', namespace, 'delete', 'testworkflow', copyName, '--ignore-not-found'], { capture: true }),
      };
    },

    async runWorkflow(name) {
      const env = { KUBECONFIG: pinned.path() };
      // Named by this run, so that its failure is looked up as itself and never as the latest one.
      output.execution = `${name}-${runId.split('-').at(-1)}`;
      try {
        await show('testkube', ['run', 'testworkflow', name, '--name', output.execution, '--watch'], { env });
        return true;
      } catch (err) {
        if (/is not installed/.test(err.message)) throw err;
        return false;
      }
    },

    async checkClientAddress() {
      await verifyClientAddress();
    },

    async waitForSync(apps) {
      await waitFor(5 * 60, () => {
        const pending = apps.filter((name) => {
          const app = getJson('application', name);
          return !isAutoSyncOn(app) || app.status?.sync?.status !== 'Synced' || app.status?.health?.status !== 'Healthy';
        });
        return pending.length === 0 ? null : `${pending.join(', ')} not yet Synced and Healthy`;
      });
    },

    dispose() {
      pinned.dispose();
    },
  };
}

async function main(argv) {
  const options = parseArgs(argv);
  const files = options.only ? [] : changedFiles(options.changed);
  const selection = options.only
    ? { apps: NAMES.filter((n) => options.only.includes(n)), tests: true }
    : selectApps(files);
  if (options.list) {
    console.log(JSON.stringify(selection));
    return 0;
  }
  if (selection.apps.length === 0 && !selection.tests) {
    const { needsCluster, reason } = clusterVerdict(files);
    // Gateway, realm, secrets and platform files deploy through ArgoCD, which this script does not drive.
    const note = needsCluster ? ` ${reason}, but no app to deploy: verify it with ArgoCD pointed at the branch.` : '';
    console.log(`cluster-verify: nothing deployable or tested differs from ${options.changed}.${note} Name apps with COMPONENTS=...`);
    return 0;
  }
  const verdict = options.only ? { needsCluster: true } : clusterVerdict(files);
  if (!verdict.needsCluster) {
    console.log(
      `cluster-verify: no cluster is needed: ${verdict.reason}. make verify covers it before merge, with the browser tests against make preview ` +
        'for a UI or API change (e2e/README.md), and the dev Testkube runs after it. Fix a failed dev run at once. Nothing was paused or deployed. Name apps with COMPONENTS=... to run it anyway.',
    );
    return 0;
  }
  // Before the first shared change, pruned image tags included. A build of a service cleans
  // microservices/target, so it takes this worktree's Maven lock too, or neither is held.
  const lock = acquire({
    command: 'cluster-verify',
    cluster: true,
    maven: selection.apps.some((name) => appNamed(name).kind === 'service'),
  });
  let restored = true;
  try {
    return await verifyOnCluster(options, selection, lock, (ok) => (restored = ok));
  } finally {
    lock.release({ restored });
  }
}

async function verifyOnCluster(options, selection, lock, setRestored) {
  kubectl(['config', 'get-contexts', CONTEXT], { capture: true });
  // Fail before the build, not after it; disableAutoSync checks again.
  if (selection.apps.length > 0 && !isAutoSyncOn(getJson('application', ROOT_APP))) {
    throw new Error(`auto-sync is already off for ${ROOT_APP}. Another cluster-verify may be running; if not, run make cluster-reset`);
  }
  // Before the first build or change; the staged disk checks stay where the space may have changed.
  if (!(await preflight(planCluster(selection, { context: CONTEXT })))) return 2;
  // A deploy reads the ApplicationSets with the scripts' YAML package.
  if (selection.apps.length > 0 && !(await installPackages('scripts', { ci: false }))) throw new Error('npm ci in scripts/ failed');

  const interrupted = watchInterrupts('cluster-verify', 'auto-sync');

  console.log(`cluster-verify: apps [${selection.apps.join(', ')}], tests ${selection.tests ? 'yes' : 'no'}`);
  const timestamp = new Date().toISOString().replace(/\D/g, '');
  const runId = `cluster-verify-${timestamp}-${process.pid}-${randomBytes(4).toString('hex')}`;
  const diagnostics = commandDiagnostics({ command: 'cluster-verify', interrupted });
  const ops = clusterOps({ runId, output: diagnostics.output });
  const pauseTriggers = ops.pauseTriggers;
  // The first change a process that dies could not undo.
  ops.pauseTriggers = () => {
    lock.markChanged();
    return pauseTriggers();
  };
  const result = await runClusterVerify(selection, ops, {
    log: (msg) => console.log(`\n=== cluster-verify: ${msg}`),
    interrupted,
    diagnostics,
  });
  ops.dispose();
  setRestored(result.restoreErrors.length === 0);

  console.log('\n=== cluster-verify summary');
  if (result.ok) console.log('ok: deployed, tested and restored');
  if (result.error) console.error(`FAIL: ${result.error.message}`);
  if (result.diagnosis) console.error(result.diagnosis.join('\n'));
  for (const err of result.restoreErrors) console.error(`RESTORE FAILED: ${err.message}`);
  for (const err of result.cleanupErrors) console.error(`CLEANUP FAILED: ${err.message}`);
  if (result.restoreErrors.length > 0) console.error('Check the reported restore failures. Once the affected Deployments use dev images, run make cluster-reset to restore any paused TestTriggers.');
  if (result.interrupted) return 130;
  return result.ok ? 0 : 1;
}

runMain(import.meta.url, 'cluster-verify', main, { failure: 2 });
