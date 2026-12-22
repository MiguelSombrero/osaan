#!/usr/bin/env node
// Deploys the working tree to k3d with local images and runs the Testkube
// workflows. Recovery keeps TestTriggers paused until dev images return.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APPS as APPS, DEPLOYED_APP_NAMES as NAMES, REGISTRY_FILE, WORKFLOWS, appNamed, sourcePaths } from './apps.mjs';
import { verifyClientAddress } from './check-client-address.mjs';
import { summarize } from './cluster-status.mjs';
import { isMainScript } from './lib/main-script.mjs';
import { acquire } from './locks.mjs';
import { diskVerdict, logProbe, planCluster, preflight } from './prerequisites.mjs';
import { changedFiles, installPackages } from './verify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLUSTER = 'osaan-dev';
export const CONTEXT = `k3d-${CLUSTER}`;
const NAMESPACE = 'osaan-dev';
// Where Testkube mounts a workflow's git content.
const REPO_MOUNT = '/data/repo';
const MANAGED_BY = { 'app.kubernetes.io/managed-by': 'cluster-verify' };

export const ROOT_APP = 'osaan-apps';
const TRIGGERS = 'testtriggers.tests.testkube.io';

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

export function parseArgs(argv) {
  const options = { only: null, changed: 'origin/dev', list: false, reset: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') options.list = true;
    else if (arg === '--reset') options.reset = true;
    else if (arg === '--only' || arg === '--changed') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} needs a value`);
      if (arg === '--changed') options.changed = value;
      else {
        options.only = value.split(',').filter(Boolean);
        for (const name of options.only) {
          if (!NAMES.includes(name)) throw new Error(`unknown component "${name}"; known: ${NAMES.join(', ')}`);
        }
      }
    } else throw new Error(`unknown argument "${arg}"`);
  }
  return options;
}

class Interrupted extends Error {
  constructor() {
    super('interrupted');
  }
}

// Undos run in reverse whatever happens; a failing one does not stop the rest.
export async function runClusterVerify({ apps, tests }, ops, { log = console.log, interrupted = () => false } = {}) {
  const undo = [];
  const register = (action, restore) => undo.push({ action, restore });
  const result = { ok: false, error: null, interrupted: false, restoreErrors: [], cleanupErrors: [] };
  const step = async (label, fn) => {
    if (interrupted()) throw new Interrupted();
    log(label);
    const value = await fn();
    if (interrupted()) throw new Interrupted();
    return value;
  };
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
      await step('check the client address through the gateway', ops.checkClientAddress);
      for (const workflow of WORKFLOWS) {
        const copy = await step(`create ${workflow} with the working tree's e2e/`, async () => {
          const created = await ops.createWorkflowCopy(workflow);
          register(`delete TestWorkflow ${created.name}`, created.remove);
          return created;
        });
        const passed = await step(`run ${copy.name}`, () => ops.runWorkflow(copy.name));
        if (!passed) throw new Error(`workflow ${copy.name} failed`);
      }
    }
    // A passing test says nothing about the branch if ArgoCD synced meanwhile.
    if (apps.length > 0) await step('check that auto-sync stayed off', () => ops.checkStillPaused([ROOT_APP, ...apps]));
    result.ok = true;
  } catch (err) {
    result.error = err;
    // Ctrl-C also fails the running command, before the check between steps.
    result.interrupted = err instanceof Interrupted || interrupted();
  }
  if (undo.length > 0) log('restore auto-sync and remove the workflow copies');
  for (const { action, restore } of undo.reverse()) {
    try {
      await restore();
    } catch (err) {
      result.restoreErrors.push(new Error(`${action}: ${err.message}`));
    }
  }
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

export function trackingId(app, object) {
  const group = object.apiVersion.includes('/') ? object.apiVersion.split('/')[0] : '';
  const namespace = object.metadata.namespace ?? NAMESPACE;
  return `${app}:${group}/${object.kind}:${namespace}/${object.metadata.name}`;
}

// Tracked as the app's own, so ArgoCD reverts and prunes them once auto-sync is back.
export function withTracking(app, objects) {
  return objects.map((object) => {
    const copy = structuredClone(object);
    copy.metadata.annotations = { ...copy.metadata.annotations, 'argocd.argoproj.io/tracking-id': trackingId(app, object) };
    return copy;
  });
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

export function sh(cmd, args, { input, capture = false, env, cwd = '.' } = {}) {
  if (!capture) console.log(`$ ${cwd === '.' ? '' : `cd ${cwd} && `}${[cmd, ...args].join(' ')}`);
  const result = spawnSync(cmd, args, {
    cwd: join(ROOT, cwd),
    input,
    env: env ? { ...process.env, ...env } : process.env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    // Short captured commands get their own process group, so a second Ctrl-C
    // cannot kill the patches that restore auto-sync.
    detached: capture,
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
  });
  if (result.error) throw new Error(result.error.code === 'ENOENT' ? `${cmd} is not installed` : result.error.message);
  if (result.status !== 0) {
    const detail = capture && result.stderr ? `: ${result.stderr.trim()}` : '';
    const shown = args.filter((a, i) => a !== '--context' && args[i - 1] !== '--context').slice(0, 4);
    throw new Error(`${[cmd, ...shown].join(' ')} exited with ${result.status ?? result.signal}${detail}`);
  }
  return result.stdout;
}

function processIsRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err.code === 'ESRCH') return false;
    if (err.code === 'EPERM') return true;
    throw err;
  }
}

export function imageStorageOps({ runId, command = sh }) {
  const docker = (...args) => command('docker', args, { capture: true });
  const listTags = () => docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}', 'osaan-local/*').trim().split('\n');
  return {
    pruneImages() {
      const tags = listTags().flatMap((image) => {
        const [repository, id] = image.split(':');
        if (!repository.startsWith('osaan-local/') || !NAMES.includes(repository.slice('osaan-local/'.length))) return [];
        // Also matches the old timestamp-only tags.
        const run = id?.match(/^cluster-verify-(\d{17})-([1-9]\d{0,8})-[0-9a-f]{8}$/);
        const timestamp = run?.[1] ?? id?.match(/^\d{14}$/)?.[0].padEnd(17, '0');
        return timestamp ? [{ image, id, timestamp, pid: run ? Number(run[2]) : null }] : [];
      });
      tags.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id.localeCompare(a.id));
      const latest = tags[0]?.id;
      // Old tags record no owner PID: keep them while any other run is visible.
      const legacyRunMayBeActive = tags.some(({ id, pid }) => id !== latest && pid === null) &&
        command('ps', ['-ww', '-A', '-o', 'pid=', '-o', 'args='], { capture: true }).split('\n').some((line) => {
          const owner = line.match(/^\s*(\d+)\s+(?:\S*\/)?node(?:js)?\s+/);
          return owner && Number(owner[1]) !== process.pid && /[\s/]cluster-verify\.mjs(?:\s|$)/.test(line);
        });
      for (const { image, id, pid } of tags) {
        if (id === runId || id === latest) continue;
        if (pid === null ? legacyRunMayBeActive : processIsRunning(pid)) continue;
        try {
          docker('image', 'rm', '--no-prune', image);
        } catch (err) {
          // A concurrent run may have already removed this tag.
          if (listTags().includes(image)) throw err;
        }
      }
    },

    // k3d imports under docker.io/; an image already gone is fine.
    removeNodeImages(images) {
      const errors = [];
      for (const image of images) {
        try {
          docker('exec', `${CONTEXT}-server-0`, 'crictl', 'rmi', `docker.io/${image}`);
        } catch (err) {
          if (!/not found|no such image/i.test(err.message)) errors.push(`${image}: ${err.message}`);
        }
      }
      if (errors.length > 0) throw new Error(`could not remove from the k3d node: ${errors.join('; ')}`);
    },

    // The same read as the up-front probe of make doctor (prerequisites.mjs), at each stage where
    // the space may have changed.
    checkDisk(stage) {
      const node = `${CONTEXT}-server-0`;
      const started = Date.now();
      let message = '';
      try {
        diskVerdict(docker('exec', node, 'df', '-kP', '/var/lib/kubelet'), stage, node);
      } catch (error) {
        message = error.message;
        throw error;
      } finally {
        logProbe({ command: 'cluster-verify', probe: 'docker-disk', ms: Date.now() - started, chars: message.length, result: message ? 'stopped' : 'ok' });
      }
    },
  };
}

export const kubectl = (args, options) => sh('kubectl', ['--context', CONTEXT, ...args], options);
export const getJson = (kind, name, namespace = 'argocd') =>
  JSON.parse(kubectl(['-n', namespace, 'get', kind, name, '-o', 'json'], { capture: true }));
export const patch = (kind, name, body, namespace = 'argocd') =>
  kubectl(['-n', namespace, 'patch', kind, name, '--type', 'merge', '-p', JSON.stringify(body)], { capture: true });

// kubectl prints one JSON object per document, concatenated.
export function parseJsonStream(text) {
  const objects = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') {
      if (depth++ === 0) start = i;
    } else if (c === '}' && --depth === 0) objects.push(JSON.parse(text.slice(start, i + 1)));
  }
  return objects.flatMap((o) => (o.kind === 'List' ? o.items : [o]));
}

// Objects without a namespace get `namespace`, as ArgoCD gives them the
// destination's; kubectl would say `default`.
function toObjects(yaml, namespace) {
  return parseJsonStream(kubectl([...(namespace ? ['-n', namespace] : []), 'create', '--dry-run=client', '-o', 'json', '-f', '-'], { input: yaml, capture: true }));
}

export const isAutoSyncOn = (app) => Boolean(app.spec.syncPolicy?.automated) && app.spec.syncPolicy.automated.enabled !== false;

function e2eFiles() {
  const listed = [
    ...sh('git', ['ls-files', '-z', 'e2e'], { capture: true }).split('\0'),
    ...sh('git', ['ls-files', '-z', '--others', '--exclude-standard', 'e2e'], { capture: true }).split('\0'),
  ];
  const paths = [...new Set(listed.filter(Boolean))].filter((p) => existsSync(join(ROOT, p)) && statSync(join(ROOT, p)).isFile());
  const files = paths.sort().map((path) => {
    const bytes = readFileSync(join(ROOT, path));
    if (bytes.includes(0)) throw new Error(`${path} is binary; a workflow copy can only carry text files`);
    return { path, content: bytes.toString('utf8') };
  });
  const size = files.reduce((n, f) => n + Buffer.byteLength(f.content), 0);
  if (size > 1024 * 1024) throw new Error(`e2e/ is ${Math.round(size / 1024)} KiB; a workflow copy holds at most 1 MiB`);
  return files;
}

// The TestTrigger events that deploying a local image causes.
const ROLLOUT_EVENTS = new Set(['deployment-image-update', 'deployment-generation-modified']);

const runsAWorkflow = (workflows, { name, nameRegex } = {}) =>
  workflows.some((workflow) => (name ? workflow === name : nameRegex ? new RegExp(nameRegex).test(workflow) : false));

// A disabled trigger drops events (checked before its delay), so nothing runs late.
export function triggerOps({ command = sh, settle = () => sleep(10_000), workflows = WORKFLOWS } = {}) {
  const kubectlIn = (namespace, ...args) =>
    command('kubectl', ['--context', CONTEXT, '-n', namespace, ...args], { capture: true });
  const setDisabled = (name, disabled) =>
    kubectlIn('testkube', 'patch', 'testtrigger', name, '--type', 'merge', '-p', JSON.stringify({ spec: { disabled } }));
  const enable = (names) => {
    const errors = [];
    for (const name of names) {
      try {
        setDisabled(name, null);
      } catch (err) {
        errors.push(`${name}: ${err.message}`);
      }
    }
    if (errors.length > 0) throw new Error(`could not enable TestTriggers: ${errors.join('; ')}`);
  };

  return {
    async pauseTriggers() {
      const triggers = JSON.parse(kubectlIn('testkube', 'get', TRIGGERS, '-o', 'json')).items.filter(
        (t) => ROLLOUT_EVENTS.has(t.spec.event) && runsAWorkflow(workflows, t.spec.testSelector),
      );
      const off = triggers.filter((t) => t.spec.disabled).map((t) => t.metadata.name);
      if (off.length > 0) {
        throw new Error(
          `TestTrigger ${off.join(', ')} is already disabled. Another cluster-verify may be running; if not, run make cluster-reset`,
        );
      }
      const disabled = [];
      try {
        for (const { metadata } of triggers) {
          setDisabled(metadata.name, true);
          disabled.push(metadata.name);
        }
        // Testkube hears of the change through a watch of its own.
        await settle();
      } catch (err) {
        try {
          enable(disabled);
        } catch (restoreError) {
          throw new Error(`${err.message}; ${restoreError.message}; run make cluster-reset`);
        }
        throw err;
      }
      return {
        names: disabled,
        async resume() {
          // Let Testkube see the last image update while the triggers are still off.
          await settle();
          enable(disabled);
        },
      };
    },

    restoreDeclaredTriggers(objects) {
      for (const t of objects.filter((o) => o.kind === 'TestTrigger')) setDisabled(t.metadata.name, t.spec.disabled ?? null);
    },
  };
}

const workloadName = ({ metadata }) => `${metadata.namespace ?? NAMESPACE}/${metadata.name}`;
const imageName = (image) => image.replace(/^docker\.io\//, '');

function containerImages(spec) {
  return ['containers', 'initContainers', 'ephemeralContainers']
    .flatMap((kind) => (spec[kind] ?? []).map(({ name, image }) => [kind, name, imageName(image)]));
}

const deploymentImages = (deployment) => JSON.stringify(containerImages(deployment.spec.template.spec).sort());

export function deploymentImageOps({ command = sh, timeout = 5 * 60, interval = 5000 } = {}) {
  const expected = new Map();
  const get = (...args) => JSON.parse(command('kubectl', ['--context', CONTEXT, 'get', ...args, '-o', 'json'], { capture: true })).items;
  const currentDeployments = () => new Map(get('deployments', '--all-namespaces').map((d) => [workloadName(d), d]));
  return {
    rememberDeployments(deployments) {
      if (deployments.length === 0) return;
      const current = currentDeployments();
      for (const deployment of deployments) {
        const name = workloadName(deployment);
        const before = current.get(name);
        expected.set(name, before ? deploymentImages(before) : null);
      }
    },

    async waitForDevImages(synced) {
      if (expected.size === 0) return;
      await waitFor(timeout, () => {
        const current = currentDeployments();
        const pending = [];
        for (const [name, before] of expected) {
          const deployment = current.get(name);
          const images = deployment ? deploymentImages(deployment) : null;
          const local = deployment && containerImages(deployment.spec.template.spec).some(([, , image]) => image.startsWith('osaan-local/'));
          // A successful sync may have picked up a newer dev image during the run.
          if (local || (!synced && images !== before)) pending.push(name);
        }
        return pending.length === 0 ? null : `${pending.join(', ')} have not returned to their dev images`;
      }, interval);
    },

    async imageReferences(images) {
      const wanted = new Set(images);
      const references = new Map();
      for (const workload of get('deployments,replicasets,pods', '--all-namespaces')) {
        if (workload.kind === 'ReplicaSet' && workload.spec.replicas === 0) continue;
        if (workload.kind === 'Pod' && ['Succeeded', 'Failed'].includes(workload.status?.phase)) continue;
        const spec = workload.kind === 'Pod' ? workload.spec : workload.spec.template.spec;
        const used = new Set(containerImages(spec).map(([, , image]) => image));
        for (const image of used) {
          if (!wanted.has(image)) continue;
          if (!references.has(image)) references.set(image, []);
          references.get(image).push(`${workload.kind} ${workloadName(workload)}`);
        }
      }
      return references;
    },
  };
}

// Pins Testkube's CLI to the cluster without changing the user's context.
export function pinnedKubeconfig() {
  let dir = null;
  return {
    path() {
      if (!dir) {
        dir = mkdtempSync(join(tmpdir(), 'cluster-verify-'));
        writeFileSync(join(dir, 'config'), kubectl(['config', 'view', '--minify', '--flatten'], { capture: true }), { mode: 0o600 });
      }
      return join(dir, 'config');
    },
    dispose() {
      if (dir) rmSync(dir, { recursive: true, force: true });
    },
  };
}

// Returns what puts it back. An ApplicationSet that still owned the field would
// turn it on again, which is checked for.
export async function disableAutoSync(name) {
  const app = getJson('application', name);
  if (!isAutoSyncOn(app)) {
    throw new Error(
      `auto-sync is already off for ${name}. Another cluster-verify may be running; if not, run make cluster-reset`,
    );
  }
  const { automated } = app.spec.syncPolicy;
  patch('application', name, { spec: { syncPolicy: { automated: null } } });
  const restore = async () => patch('application', name, { spec: { syncPolicy: { automated } } });
  try {
    await sleep(3000);
    if (isAutoSyncOn(getJson('application', name))) throw new Error(`auto-sync of ${name} was turned back on`);
  } catch (err) {
    await restore().catch(() => {});
    throw err;
  }
  return restore;
}

function clusterOps({ runId }) {
  const deployments = new Map();
  const pinned = pinnedKubeconfig();
  const images = deploymentImageOps();

  return {
    ...imageStorageOps({ runId }),
    ...triggerOps(),
    ...images,
    async build(name) {
      const image = `osaan-local/${name}:${runId}`;
      for (const [cmd, args, options] of buildCommands(appNamed(name), image)) sh(cmd, args, options);
      return image;
    },

    async importImages(images) {
      sh('k3d', ['image', 'import', '--cluster', CLUSTER, ...images]);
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
      kubectl(['apply', '-f', '-'], { input: JSON.stringify({ apiVersion: 'v1', kind: 'List', items: objects }) });
      deployments.set(
        name,
        appDeployments.map((o) => ({ namespace: o.metadata.namespace ?? NAMESPACE, name: o.metadata.name })),
      );
    },

    async waitForRollout(name) {
      for (const d of deployments.get(name) ?? []) {
        kubectl(['-n', d.namespace, 'rollout', 'status', `deployment/${d.name}`, '--timeout=5m']);
      }
    },

    async createWorkflowCopy(name) {
      const [manifest] = toObjects(readFileSync(join(ROOT, `${ENVIRONMENT}/testkube/${name}.yaml`), 'utf8'));
      const copy = workflowCopy(manifest, e2eFiles());
      kubectl(['apply', '-f', '-'], { input: JSON.stringify(copy) });
      const { name: copyName, namespace } = copy.metadata;
      return {
        name: copyName,
        remove: async () => kubectl(['-n', namespace, 'delete', 'testworkflow', copyName, '--ignore-not-found'], { capture: true }),
      };
    },

    async runWorkflow(name) {
      const env = { KUBECONFIG: pinned.path() };
      try {
        sh('testkube', ['run', 'testworkflow', name, '--watch'], { env });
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

export async function waitFor(seconds, check, interval = 5000) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const pending = check();
    if (pending === null) return;
    if (Date.now() > deadline) throw new Error(`timed out after ${seconds}s: ${pending}`);
    await sleep(interval);
  }
}

async function reset() {
  // Alone takes over the lock of an owner that died with the cluster changed.
  const lock = acquire({ command: 'cluster-reset', cluster: true, takeOver: true });
  try {
    await restoreFromDev();
  } finally {
    lock.release();
  }
}

async function restoreFromDev() {
  const log = (msg) => console.log(`\n=== cluster-reset: ${msg}`);
  log('fetch origin dev');
  try {
    sh('git', ['fetch', '--quiet', 'origin', 'dev']);
  } catch (err) {
    console.error(`warning: ${err.message}; using the origin/dev already fetched`);
  }
  const fromDev = (path) => sh('git', ['show', `origin/dev:${path}`], { capture: true });

  log('delete workflow copies');
  kubectl(['-n', 'testkube', 'delete', 'testworkflow', '-l', 'app.kubernetes.io/managed-by=cluster-verify', '--ignore-not-found']);

  log(`restore the sync policy of ${ROOT_APP}`);
  const [root] = toObjects(fromDev('argocd/app-of-apps.yaml'));
  patch('application', ROOT_APP, { spec: { syncPolicy: root.spec.syncPolicy } });

  const files = sh('git', ['ls-tree', '-r', '--name-only', 'origin/dev', 'argocd/apps/'], { capture: true })
    .split('\n')
    .filter((f) => /\.ya?ml$/.test(f));
  const declared = toObjects(files.map(fromDev).join('\n---\n')).filter((o) => o.kind === 'ApplicationSet');
  const live = JSON.parse(kubectl(['-n', 'argocd', 'get', 'applications', '-o', 'json'], { capture: true })).items;
  for (const appset of declared) {
    log(`restore ${appset.metadata.name} and its apps`);
    patch('applicationset', appset.metadata.name, {
      spec: { ignoreApplicationDifferences: appset.spec.ignoreApplicationDifferences ?? null },
    });
    const children = live.filter((a) => a.metadata.ownerReferences?.some((r) => r.kind === 'ApplicationSet' && r.name === appset.metadata.name));
    for (const app of children) patch('application', app.metadata.name, { spec: { syncPolicy: appset.spec.template.spec.syncPolicy } });
  }

  const restoreTriggers = async () => {
    log('restore the TestTriggers');
    const manifests = sh('git', ['ls-tree', '-r', '--name-only', 'origin/dev', `${ENVIRONMENT}/testkube/`], { capture: true })
      .split('\n')
      .filter((f) => /\.ya?ml$/.test(f));
    triggerOps().restoreDeclaredTriggers(toObjects(manifests.map(fromDev).join('\n---\n')));
  };

  log('hard-refresh every app and wait until all are Synced and Healthy');
  kubectl(['-n', 'argocd', 'annotate', 'applications', '--all', 'argocd.argoproj.io/refresh=hard', '--overwrite'], { capture: true });
  await sleep(5000);
  let rows = [];
  try {
    await waitFor(10 * 60, () => {
      const status = summarize(JSON.parse(kubectl(['get', 'applications.argoproj.io', '-A', '-o', 'json'], { capture: true })));
      rows = status.rows;
      return status.ok ? null : `not Synced and Healthy: ${status.notReady.join(', ')}`;
    });
  } finally {
    for (const r of rows) console.log(`${r.name.padEnd(30)}  ${r.sync.padEnd(10)}  ${r.health}`);
    // Last, so dev's images coming back do not start the workflows.
    await restoreTriggers();
  }
}

async function main(argv) {
  const options = parseArgs(argv);
  if (options.reset) {
    await reset();
    return 0;
  }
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
  if (selection.apps.length > 0 && !installPackages('scripts', { ci: false })) throw new Error('npm ci in scripts/ failed');

  let interrupted = false;
  const onSignal = (signal) => {
    if (!interrupted) console.error(`\ncluster-verify: ${signal}; finishing the current step, then restoring auto-sync`);
    interrupted = true;
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  console.log(`cluster-verify: apps [${selection.apps.join(', ')}], tests ${selection.tests ? 'yes' : 'no'}`);
  const timestamp = new Date().toISOString().replace(/\D/g, '');
  const runId = `cluster-verify-${timestamp}-${process.pid}-${randomBytes(4).toString('hex')}`;
  const ops = clusterOps({ runId });
  const pauseTriggers = ops.pauseTriggers;
  // The first change a process that dies could not undo.
  ops.pauseTriggers = () => {
    lock.markChanged();
    return pauseTriggers();
  };
  const result = await runClusterVerify(selection, ops, {
    log: (msg) => console.log(`\n=== cluster-verify: ${msg}`),
    interrupted: () => interrupted,
  });
  ops.dispose();
  setRestored(result.restoreErrors.length === 0);

  console.log('\n=== cluster-verify summary');
  if (result.ok) console.log('ok: deployed, tested and restored');
  if (result.error) console.error(`FAIL: ${result.error.message}`);
  for (const err of result.restoreErrors) console.error(`RESTORE FAILED: ${err.message}`);
  for (const err of result.cleanupErrors) console.error(`CLEANUP FAILED: ${err.message}`);
  if (result.restoreErrors.length > 0) console.error('Check the reported restore failures. Once the affected Deployments use dev images, run make cluster-reset to restore any paused TestTriggers.');
  if (result.interrupted) return 130;
  return result.ok ? 0 : 1;
}

if (isMainScript(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`cluster-verify: ${err.message}`);
      process.exit(2);
    },
  );
}
