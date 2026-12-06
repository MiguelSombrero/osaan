#!/usr/bin/env node
// Verifies the working tree in k3d-osaan-dev before it merges: builds the
// changed apps' images locally, imports them into k3d, pauses ArgoCD auto-sync
// for those apps only, deploys the branch's chart and values with the local
// images, waits for the rollout, checks through the gateway that the User UI
// limits sign-ins per client address (check-client-address.mjs), runs the
// cluster-smoke, osaan-ui-e2e and
// osaan-admin-ui-e2e Testkube workflows with the working tree's e2e/ tests, and
// restores auto-sync, also when a step fails or the run is interrupted. ArgoCD
// then returns the apps to what dev declares, and the images the run imported
// are removed from the k3d node. The TestTriggers that would run dev's
// workflows on every image change are disabled until dev's images are back.
//
// Usage:
//   node scripts/cluster-verify.mjs                      what differs from origin/dev
//   node scripts/cluster-verify.mjs --changed <base>     what differs from <base>
//   node scripts/cluster-verify.mjs --only a,b           the named ArgoCD apps
//   node scripts/cluster-verify.mjs --list               print the selection and stop
//   node scripts/cluster-verify.mjs --reset              return every app to what dev declares
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { verifyClientAddress } from './check-client-address.mjs';
import { summarize } from './cluster-status.mjs';
import { changedFiles, MAVEN_SHARED_PATHS } from './verify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLUSTER = 'osaan-dev';
const CONTEXT = `k3d-${CLUSTER}`;
const MIN_DOCKER_FREE_PERCENT = 20;
const NAMESPACE = 'osaan-dev';
// Where Testkube puts a workflow's git content; the workflows' workingDir is under it.
const REPO_MOUNT = '/data/repo';
const MANAGED_BY = { 'app.kubernetes.io/managed-by': 'cluster-verify' };

export const ROOT_APP = 'osaan-apps';
export const WORKFLOWS = ['cluster-smoke', 'osaan-ui-e2e', 'osaan-admin-ui-e2e'];
const TRIGGERS = 'testtriggers.tests.testkube.io';

const SERVICE_DOCKERFILE = 'microservices/Dockerfile';
// One chart serves every app. `defaults` names the environment's file of what
// apps of the kind share (app-defaults/<defaults>.yaml); the ApplicationSets
// list it first, and a test keeps the two in step.
const CHART = 'charts/osaan-app';
const service = (name) => ({
  name,
  defaults: 'java-service',
  build: { dir: `microservices/${name}`, dockerfile: SERVICE_DOCKERFILE, maven: true },
  paths: [`microservices/${name}/`, SERVICE_DOCKERFILE, ...MAVEN_SHARED_PATHS],
});
const ui = (name, dir, defaults) => ({ name, defaults, build: { dir }, paths: [`${dir}/`] });

// Names are the ArgoCD application names.
export const APPS = [
  service('employee-service'),
  service('skill-catalog-service'),
  service('competence-profile-service'),
  service('competence-matching-service'),
  ui('osaan-ui', 'ui/osaan-ui', 'node-app'),
  ui('osaan-admin-ui', 'ui/osaan-admin-ui/frontend', 'static-site'),
  ui('osaan-admin-backend', 'ui/osaan-admin-ui/backend', 'node-app'),
];
const NAMES = APPS.map((a) => a.name);
// What cluster-verify deploys and runs belongs to the one environment it verifies.
const ENVIRONMENT = 'environments/osaan-dev';
const TEST_PATHS = ['e2e/', ...WORKFLOWS.map((w) => `${ENVIRONMENT}/testkube/${w}.yaml`)];

function appsFor(file) {
  const values = file.match(new RegExp(`^${ENVIRONMENT}/values/(.+)\\.yaml$`));
  if (values) return APPS.filter((a) => a.name === values[1]);
  const defaults = file.match(new RegExp(`^${ENVIRONMENT}/app-defaults/(.+)\\.yaml$`));
  if (defaults) return APPS.filter((a) => a.defaults === defaults[1]);
  if (file.startsWith(`${CHART}/`)) return APPS;
  return APPS.filter((a) => a.paths.some((p) => file.startsWith(p)));
}

export function selectApps(files) {
  const selected = new Set(files.flatMap((f) => appsFor(f).map((a) => a.name)));
  const apps = NAMES.filter((n) => selected.has(n));
  const tests = apps.length > 0 || files.some((f) => TEST_PATHS.some((p) => f === p || f.startsWith(p)));
  return { apps, tests };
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

// --- the run -----------------------------------------------------------------

class Interrupted extends Error {
  constructor() {
    super('interrupted');
  }
}

// Every change to the cluster pushes its undo before the next step starts;
// the undos run in reverse whatever happens, and one failing undo does not
// stop the others.
export async function runClusterVerify({ apps, tests }, ops, { log = console.log, interrupted = () => false } = {}) {
  const undo = [];
  const result = { ok: false, error: null, interrupted: false, restoreErrors: [], cleanupErrors: [] };
  const step = async (label, fn) => {
    if (interrupted()) throw new Interrupted();
    log(label);
    const value = await fn();
    if (interrupted()) throw new Interrupted();
    return value;
  };
  const checkDisk = (stage) => step(`check Docker disk ${stage}`, () => ops.checkDisk(stage));
  let paused = false;
  let resumeTriggers = null;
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
      resumeTriggers = await ops.pauseTriggers();
    });
    if (apps.length > 0) {
      await step(`pause auto-sync of ${ROOT_APP}`, async () => undo.push(await ops.disableAutoSync(ROOT_APP)));
      paused = true;
      for (const app of apps) {
        await step(`pause auto-sync of ${app}`, async () => {
          undo.push(await ops.ignoreSyncPolicy(app));
          undo.push(await ops.disableAutoSync(app));
        });
      }
      for (const app of apps) await step(`deploy ${app} with ${images[app]}`, () => ops.deploy(app, images[app]));
      for (const app of apps) await step(`wait for ${app} to roll out`, () => ops.waitForRollout(app));
    }
    if (tests) {
      await step('check the client address through the gateway', ops.checkClientAddress);
      for (const workflow of WORKFLOWS) {
        const copy = await step(`create ${workflow} with the working tree's e2e/`, async () => {
          const created = await ops.createWorkflowCopy(workflow);
          undo.push(created.remove);
          return created;
        });
        const passed = await step(`run ${copy.name}`, () => ops.runWorkflow(copy.name));
        if (!passed) throw new Error(`workflow ${copy.name} failed`);
      }
    }
    // A passing test says nothing about the branch if ArgoCD synced meanwhile.
    if (paused) await step('check that auto-sync stayed off', () => ops.checkStillPaused([ROOT_APP, ...apps]));
    result.ok = true;
  } catch (err) {
    result.error = err;
    // Ctrl-C reaches the running command too, so its step fails rather than
    // reaching the check between steps.
    result.interrupted = err instanceof Interrupted || interrupted();
  }
  if (undo.length > 0) log('restore auto-sync and remove the workflow copies');
  for (const fn of undo.reverse()) {
    try {
      await fn();
    } catch (err) {
      result.restoreErrors.push(err);
    }
  }
  // After Ctrl-C the user wants out: auto-sync is back, ArgoCD finishes alone.
  if (paused && result.restoreErrors.length === 0 && !result.interrupted) {
    log(`wait for ArgoCD to return ${apps.join(', ')} to dev`);
    try {
      await ops.waitForSync(apps);
    } catch (err) {
      log(`warning: ${err.message}`);
    }
  }
  // ArgoCD putting dev's images back is an image update too, so the triggers
  // stay disabled until it has, even after Ctrl-C. Then nothing runs the local
  // images any more.
  const restored = result.restoreErrors.length === 0;
  if (paused && restored) {
    log("wait for dev's images");
    try {
      await ops.waitForDevImages();
    } catch (err) {
      log(`warning: ${err.message}`);
    }
  }
  if (imported.length > 0) {
    // With auto-sync still off a pod may run them, and make cluster-reset
    // leaves them in the node: the run already says so.
    if (restored) {
      log('remove the imported images from the k3d node');
      try {
        await ops.removeNodeImages(imported);
      } catch (err) {
        result.cleanupErrors.push(err);
      }
    } else log(`warning: auto-sync was not restored, so ${imported.join(', ')} stay in the k3d node`);
  }
  if (resumeTriggers) {
    log('enable the TestTriggers');
    try {
      await resumeTriggers();
    } catch (err) {
      result.restoreErrors.push(err);
    }
  }
  result.ok = result.ok && result.restoreErrors.length === 0 && result.cleanupErrors.length === 0;
  return result;
}

// --- what goes into the cluster ----------------------------------------------

export function trackingId(app, object) {
  const group = object.apiVersion.includes('/') ? object.apiVersion.split('/')[0] : '';
  const namespace = object.metadata.namespace ?? NAMESPACE;
  return `${app}:${group}/${object.kind}:${namespace}/${object.metadata.name}`;
}

// ArgoCD's tracking annotation keeps the objects the app's own: while paused
// it shows them OutOfSync, and when auto-sync is back it reverts and prunes them.
export function withTracking(app, objects) {
  return objects.map((object) => {
    const copy = structuredClone(object);
    copy.metadata.annotations = { ...copy.metadata.annotations, 'argocd.argoproj.io/tracking-id': trackingId(app, object) };
    return copy;
  });
}

// A copy under its own name, with fresh metadata so ArgoCD neither tracks nor
// prunes it, that runs the given files instead of cloning dev.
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
  return copy;
}

// The image must hold only the working tree: `clean` drops classes another
// branch's build left in target/, which Spring would load as well.
export function buildCommands(app, image) {
  const commands = [];
  if (app.build.maven) {
    commands.push([
      './mvnw',
      ['-B', '--no-transfer-progress', '-q', '-pl', app.name, '-am', 'clean', 'package', '-DskipTests'],
      { cwd: 'microservices' },
    ]);
  }
  const file = app.build.dockerfile ? ['-f', app.build.dockerfile] : [];
  commands.push(['docker', ['build', ...file, '-t', image, app.build.dir]]);
  return commands;
}

// --- commands ----------------------------------------------------------------

function sh(cmd, args, { input, capture = false, env, cwd = '.' } = {}) {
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
        // New tags record the controller PID, which is shared across worktrees
        // on the host. Recognize the old timestamp-only tags for cleanup too.
        const run = id?.match(/^cluster-verify-(\d{17})-([1-9]\d{0,8})-[0-9a-f]{8}$/);
        const timestamp = run?.[1] ?? id?.match(/^\d{14}$/)?.[0].padEnd(17, '0');
        return timestamp ? [{ image, id, timestamp, pid: run ? Number(run[2]) : null }] : [];
      });
      tags.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id.localeCompare(a.id));
      const latest = tags[0]?.id;
      // Older worktrees have timestamp-only tags with no recorded owner.
      // Defer their cleanup while another verification process is visible.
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

    // `k3d image import` puts each image in the node's containerd under docker.io/.
    // An image that is gone already is what this wants.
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

    checkDisk(stage) {
      const node = `${CONTEXT}-server-0`;
      const output = docker('exec', node, 'df', '-kP', '/var/lib/kubelet');
      const [, blocks, , available] = output.trim().split('\n').at(-1).trim().split(/\s+/);
      const total = Number(blocks);
      const free = Number(available);
      if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(free) || free > total) {
        throw new Error(`could not read Docker disk space ${stage} from ${node}`);
      }
      const percent = (Math.max(0, free) * 100) / total;
      if (percent < MIN_DOCKER_FREE_PERCENT) {
        const shown = (Math.floor(percent * 100) / 100).toFixed(2);
        throw new Error(
          `Docker disk ${stage}: ${shown}% free, ${MIN_DOCKER_FREE_PERCENT}% required. ` +
          'Free up space by removing unused Docker images or containers, or increase Docker’s disk limit, then retry make cluster-verify.',
        );
      }
    },
  };
}

const kubectl = (args, options) => sh('kubectl', ['--context', CONTEXT, ...args], options);
const getJson = (kind, name, namespace = 'argocd') =>
  JSON.parse(kubectl(['-n', namespace, 'get', kind, name, '-o', 'json'], { capture: true }));
const patch = (kind, name, body, namespace = 'argocd') =>
  kubectl(['-n', namespace, 'patch', kind, name, '--type', 'merge', '-p', JSON.stringify(body)], { capture: true });

// kubectl prints one JSON object per input document, one after another, so
// split the stream at each top-level object's closing brace.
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

// kubectl parses the YAML, so the script needs no YAML library.
// An object that names no namespace gets `namespace`, as ArgoCD gives the chart's
// output the Application's destination; kubectl would otherwise say `default`.
// Left out, an object keeps its own namespace.
function toObjects(yaml, namespace) {
  return parseJsonStream(kubectl([...(namespace ? ['-n', namespace] : []), 'create', '--dry-run=client', '-o', 'json', '-f', '-'], { input: yaml, capture: true }));
}

const isAutoSyncOn = (app) => Boolean(app.spec.syncPolicy?.automated) && app.spec.syncPolicy.automated.enabled !== false;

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

// A disabled TestTrigger drops the events it sees (Testkube checks the flag
// when the event arrives, before the trigger's delay), so nothing is run late.
export function triggerOps({ runId, command = sh, settle = () => sleep(10_000), interval = 5000 }) {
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
        errors.push(err.message);
      }
    }
    if (errors.length > 0) throw new Error(errors.join('; '));
  };

  return {
    async pauseTriggers() {
      const triggers = JSON.parse(kubectlIn('testkube', 'get', TRIGGERS, '-o', 'json')).items.filter(
        (t) => t.spec.event === 'deployment-image-update' && WORKFLOWS.includes(t.spec.testSelector?.name),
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
        enable(disabled);
        throw err;
      }
      return async () => {
        // Let Testkube see the last image update while the triggers are still off.
        await settle();
        enable(disabled);
      };
    },

    restoreDeclaredTriggers(objects) {
      for (const t of objects.filter((o) => o.kind === 'TestTrigger')) setDisabled(t.metadata.name, t.spec.disabled ?? null);
    },

    async waitForDevImages() {
      await waitFor(5 * 60, () => {
        const local = JSON.parse(kubectlIn(NAMESPACE, 'get', 'deployments', '-o', 'json'))
          .items.filter((d) => d.spec.template.spec.containers.some((c) => c.image.endsWith(`:${runId}`)))
          .map((d) => d.metadata.name);
        return local.length === 0 ? null : `${local.join(', ')} still run the local images`;
      }, interval);
    },
  };
}

function clusterOps({ runId }) {
  const deployments = new Map();
  let kubeconfigDir = null;
  // Testkube's CLI talks to the current kube context; pin it to the cluster
  // without changing the user's current context.
  const kubeconfig = () => {
    if (!kubeconfigDir) {
      kubeconfigDir = mkdtempSync(join(tmpdir(), 'cluster-verify-'));
      const config = kubectl(['config', 'view', '--minify', '--flatten'], { capture: true });
      writeFileSync(join(kubeconfigDir, 'config'), config, { mode: 0o600 });
    }
    return join(kubeconfigDir, 'config');
  };
  const appOf = (name) => APPS.find((a) => a.name === name);

  return {
    ...imageStorageOps({ runId }),
    ...triggerOps({ runId }),
    async build(name) {
      const image = `osaan-local/${name}:${runId}`;
      for (const [cmd, args, options] of buildCommands(appOf(name), image)) sh(cmd, args, options);
      return image;
    },

    async importImages(images) {
      sh('k3d', ['image', 'import', '--cluster', CLUSTER, ...images]);
    },

    async disableAutoSync(name) {
      const app = getJson('application', name);
      if (!isAutoSyncOn(app)) {
        throw new Error(
          `auto-sync is already off for ${name}. Another cluster-verify may be running; if not, run make cluster-reset`,
        );
      }
      const { automated } = app.spec.syncPolicy;
      patch('application', name, { spec: { syncPolicy: { automated: null } } });
      const restore = async () => patch('application', name, { spec: { syncPolicy: { automated } } });
      // An ApplicationSet that still owned the field would put it straight back.
      try {
        await sleep(3000);
        if (isAutoSyncOn(getJson('application', name))) throw new Error(`auto-sync of ${name} was turned back on`);
      } catch (err) {
        await restore().catch(() => {});
        throw err;
      }
      return restore;
    },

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
      // The value files the app's ApplicationSet lists, in its order.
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
      kubectl(['apply', '-f', '-'], { input: JSON.stringify({ apiVersion: 'v1', kind: 'List', items: objects }) });
      deployments.set(
        name,
        objects.filter((o) => o.kind === 'Deployment').map((o) => ({ namespace: o.metadata.namespace ?? NAMESPACE, name: o.metadata.name })),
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
      const env = { KUBECONFIG: kubeconfig() };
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
      if (kubeconfigDir) rmSync(kubeconfigDir, { recursive: true, force: true });
    },
  };
}

// Polls until check() returns null; throws its last message on timeout.
async function waitFor(seconds, check, interval = 5000) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const pending = check();
    if (pending === null) return;
    if (Date.now() > deadline) throw new Error(`timed out after ${seconds}s: ${pending}`);
    await sleep(interval);
  }
}

// --- make cluster-reset --------------------------------------------------------

async function reset() {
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
    triggerOps({}).restoreDeclaredTriggers(toObjects(manifests.map(fromDev).join('\n---\n')));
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

// --- main --------------------------------------------------------------------

async function main(argv) {
  const options = parseArgs(argv);
  if (options.reset) {
    await reset();
    return 0;
  }
  const selection = options.only
    ? { apps: NAMES.filter((n) => options.only.includes(n)), tests: true }
    : selectApps(changedFiles(options.changed));
  if (options.list) {
    console.log(JSON.stringify(selection));
    return 0;
  }
  if (selection.apps.length === 0 && !selection.tests) {
    console.log(`cluster-verify: nothing deployable or tested differs from ${options.changed}. Name apps with COMPONENTS=...`);
    return 0;
  }
  kubectl(['config', 'get-contexts', CONTEXT], { capture: true });
  // Fail before the build, not after it; disableAutoSync checks again.
  if (selection.apps.length > 0 && !isAutoSyncOn(getJson('application', ROOT_APP))) {
    throw new Error(`auto-sync is already off for ${ROOT_APP}. Another cluster-verify may be running; if not, run make cluster-reset`);
  }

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
  const result = await runClusterVerify(selection, ops, {
    log: (msg) => console.log(`\n=== cluster-verify: ${msg}`),
    interrupted: () => interrupted,
  });
  ops.dispose();

  console.log('\n=== cluster-verify summary');
  if (result.ok) console.log('ok: deployed, tested and restored');
  if (result.error) console.error(`FAIL: ${result.error.message}`);
  for (const err of result.restoreErrors) console.error(`RESTORE FAILED: ${err.message}`);
  for (const err of result.cleanupErrors) console.error(`CLEANUP FAILED: ${err.message}`);
  if (result.restoreErrors.length > 0) {
    console.error('Auto-sync may still be off or TestTriggers disabled: run make cluster-reset');
  }
  if (result.interrupted) return 130;
  return result.ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`cluster-verify: ${err.message}`);
      process.exit(2);
    },
  );
}
