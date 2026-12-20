// Read-only checks of what an expensive verification step needs, run before it starts, so that a
// missing tool, an unreachable Docker daemon, a full Docker disk or an expired mesh certificate
// shows as a named prerequisite instead of as an e2e timeout after a build and a deployment.
// `make doctor` runs all of them; `make verify` and `make cluster-verify` run those the selected
// work needs. Nothing here installs, cleans up or restarts anything.
//
// A finding stops a run only when the step it selected needs the prerequisite; every other
// finding, and every probe that could not run or did not answer in time ("unchecked"), is a
// warning. The four probes:
//   tools              a tool each selected component runs, at the version the repository pins
//   docker             the Docker daemon, for container tests and image builds
//   docker-disk        the k3d node's disk; cluster-verify checks it again at each later stage,
//                      where the space may have changed, and only `make doctor` runs it up front
//   mesh-certificates  the Istio workload certificates, through checkCertificates of cluster-status
// Each probe that fires appends one line to the trial log (trial-log.mjs).
import { execFile, execFileSync } from 'node:child_process';
import { accessSync, constants, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { SERVICE_APPS } from './apps.mjs';
import { checkCertificates, checkedCertificates } from './cluster-status.mjs';
import { appendTrial } from './trial-log.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TASK = '10-12';
export const CONTEXT = 'k3d-osaan-dev';
const MIN_DOCKER_FREE_PERCENT = 20;
const K3D_NODE = `${CONTEXT}-server-0`;
// The overhead budget is 2 s for a local run and 5 s for a cluster run; a probe past its
// deadline is unchecked. These leave room for starting the process. The environment variable
// OSAAN_PREREQUISITE_DEADLINE_MS shortens them, for the tests that hang a probe.
const DEADLINE_MS = { local: 1500, cluster: 4500 };

// Workloads a run uses, as cluster-status names them. Each selected app is a Deployment of the
// chart (`<app>-dep`, charts/osaan-app); a run whose tests drive the browser also goes through the
// ingress gateway and Keycloak. A certificate expired on any other workload is only a warning.
const GATEWAY = /^istio-system\/deploy\/istio-ingressgateway$/;
const KEYCLOAK = /^keycloak\/pod\/osaan-keycloak-\d+$/;
const APP_WORKLOAD = /^osaan-dev\/deploy\/(.+)-dep$/;

export function usedWorkloads({ apps = [], browser = false, all = false }) {
  return (name) => {
    if (all) return true;
    const app = APP_WORKLOAD.exec(name)?.[1];
    if (app && apps.includes(app)) return true;
    return browser && (GATEWAY.test(name) || KEYCLOAK.test(name));
  };
}

// The versions this checkout pins, where it pins them; a missing source gives no floor.
export function readFloors(root = ROOT) {
  const read = (path) => {
    try {
      return readFileSync(join(root, path), 'utf8');
    } catch {
      return '';
    }
  };
  const nodeMajor = Number(read('.node-version').trim()) || undefined;
  const javaMajor = Number(/<java\.version>(\d+)<\/java\.version>/.exec(read('microservices/pom.xml'))?.[1]) || undefined;
  return { nodeMajor, javaMajor, renovateRange: renovateNodeRange(read('scripts/renovate.test.mjs')) };
}

// The Node minor `.node-version` does not pin: Renovate, run by the scripts tests, declares it
// (docs/common-failures.md, renovate-node-version). It is in npm's cache once the tests ran.
function renovateNodeRange(source) {
  const version = /const RENOVATE = 'renovate@(\d+\.\d+\.\d+)'/.exec(source)?.[1];
  if (!version) return undefined;
  const cache = join(process.env.npm_config_cache ?? join(homedir(), '.npm'), '_npx');
  try {
    for (const dir of readdirSync(cache)) {
      try {
        const manifest = JSON.parse(readFileSync(join(cache, dir, 'node_modules', 'renovate', 'package.json'), 'utf8'));
        if (manifest.version === version) return manifest.engines?.node;
      } catch {
        // Not a Renovate directory.
      }
    }
  } catch {
    // No cache: the first run downloads Renovate, and nothing is known yet.
  }
  return undefined;
}

const parse = (version) => version.split('.').map(Number);
const atLeast = ([a, b, c], [x, y, z]) => a > x || (a === x && (b > y || (b === y && c >= z)));

// Only the forms Renovate declares: `^x.y.z` and `>=x.y.z`, joined by `||`. null when it cannot tell.
export function satisfiesNode(version, range) {
  const actual = parse(version);
  let known = true;
  const matches = range.split('||').map((part) => {
    const [, operator, bound] = /^\s*(\^|>=)(\d+\.\d+\.\d+)\s*$/.exec(part) ?? [];
    if (!operator) {
      known = false;
      return false;
    }
    const floor = parse(bound);
    return atLeast(actual, floor) && (operator === '>=' || actual[0] === floor[0]);
  });
  return matches.some(Boolean) ? true : known ? false : null;
}

// ---- plans: which probes a command needs ----

const finding = (probe, severity, step, observation, next, extra = {}) => ({ probe, severity, step, observation, next, ...extra });

function stepTools(component) {
  const tools = new Set();
  for (const step of component.steps) {
    if (step.kind === 'npm-ci' || ['node', 'npm', 'npx'].includes(step.cmd)) tools.add('node').add('npm');
    if (step.cmd === './mvnw') tools.add('java');
  }
  return [...tools];
}

export function planVerify(components, { floors = readFloors() } = {}) {
  const requests = [];
  const tools = [];
  const wanted = new Map();
  for (const component of components) {
    for (const name of [...stepTools(component), ...(component.tools ?? [])]) {
      // Renovate runs in the scripts component alone: it alone needs a Node minor.
      const range = name === 'node' && component.name === 'scripts' ? floors.renovateRange : undefined;
      const key = `${name}|${range ?? ''}`;
      wanted.set(key, { name, range, components: [...(wanted.get(key)?.components ?? []), component.name] });
    }
  }
  for (const { name, range, components: names } of wanted.values()) {
    const minMajor = name === 'node' ? floors.nodeMajor : name === 'java' ? floors.javaMajor : undefined;
    tools.push({ name, step: `verify ${names.join(', ')}`, minMajor, range });
  }
  if (tools.length > 0) requests.push({ probe: 'tools', tools });
  const containers = components.filter((c) => c.containers).map((c) => c.name);
  if (containers.length > 0) requests.push({ probe: 'docker', step: `verify ${containers.join(', ')} (container tests)` });
  return { command: 'verify', mode: 'local', requests };
}

export function planCluster({ apps, tests }, { floors = readFloors(), context = CONTEXT } = {}) {
  const tools = [{ name: 'kubectl', step: 'every cluster step' }];
  const requests = [];
  if (apps.length > 0) {
    tools.push({ name: 'k3d', step: `import images of ${apps.join(', ')}` });
    const services = apps.filter((a) => SERVICE_APPS.some((s) => s.name === a));
    if (services.length > 0) tools.push({ name: 'java', step: `build ${services.join(', ')}`, minMajor: floors.javaMajor });
  }
  tools.push({ name: 'istioctl', step: 'the certificate check', optional: true });
  requests.push({ probe: 'tools', tools });
  if (apps.length > 0) requests.push({ probe: 'docker', step: `build ${apps.join(', ')}` });
  requests.push({ probe: 'mesh-certificates', context, apps, browser: tests });
  return { command: 'cluster-verify', mode: 'cluster', requests };
}

export function planDoctor({ floors = readFloors(), context = CONTEXT } = {}) {
  const tools = [
    { name: 'node', step: 'make verify', minMajor: floors.nodeMajor, range: floors.renovateRange },
    { name: 'npm', step: 'make verify' },
    { name: 'java', step: 'make verify of the services', minMajor: floors.javaMajor },
    { name: 'helm', step: 'make verify of scripts' },
    { name: 'git', step: 'make verify, make cluster-verify' },
    { name: 'kubectl', step: 'make verify of scripts, make cluster-verify' },
    { name: 'k3d', step: 'make cluster-verify' },
    { name: 'istioctl', step: 'the certificate check', optional: true },
  ];
  return {
    command: 'doctor',
    mode: 'cluster',
    requests: [
      { probe: 'tools', tools },
      { probe: 'docker', step: 'container tests and image builds' },
      { probe: 'docker-disk', step: 'building and importing images (cluster-verify checks again at each stage)' },
      { probe: 'mesh-certificates', context, all: true, step: 'deploying and testing' },
    ],
  };
}

// ---- probes ----

const firstLine = (error) => String(error.message).split('\n')[0];
const missing = (error) => error.code === 'ENOENT';

const INSTALL = {
  node: (need) => `Install Node ${need.minMajor ?? 'as .node-version names'} (see .node-version) and open a new shell.`,
  java: (need) => `Install JDK ${need.minMajor ?? 'as microservices/pom.xml names'} and put it first on PATH, or set JAVA_HOME.`,
};
const installAdvice = (need) => INSTALL[need.name]?.(need) ?? `Install ${need.name} and put it on PATH.`;

async function versionOf(need, { runner, signal }) {
  if (need.name === 'node') {
    const { stdout } = await runner('node', ['--version'], { signal });
    return /(\d+\.\d+\.\d+)/.exec(stdout)?.[1] ?? null;
  }
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const { stdout, stderr } = await runner(java, ['-version'], { signal });
  return /version "(\d+(?:\.\d+)*)/.exec(`${stderr}${stdout}`)?.[1] ?? null;
}

async function toolsProbe({ tools }, ctx) {
  const check = async (need) => {
    const severity = need.optional ? 'warn' : 'stop';
    const absent = () => finding('tools', severity, need.step, `${need.name} is not installed`, installAdvice(need));
    if (!['node', 'java'].includes(need.name)) return ctx.which(need.name) ? [] : [absent()];
    let version;
    try {
      version = await versionOf(need, ctx);
    } catch (error) {
      if (missing(error)) return [absent()];
      return [finding('tools', 'warn', need.step, `could not read the version of ${need.name}: ${firstLine(error)}`, 'Run make doctor.', { unchecked: true })];
    }
    if (!version) return [finding('tools', 'warn', need.step, `could not read the version of ${need.name}`, 'Run make doctor.', { unchecked: true })];
    if (need.minMajor && parse(version)[0] < need.minMajor) {
      return [finding('tools', 'stop', need.step, `${need.name} ${version} is older than ${need.minMajor}`, installAdvice(need))];
    }
    if (need.range && satisfiesNode(version, need.range) === false) {
      return [finding('tools', 'stop', need.step, `${need.name} ${version} does not satisfy ${need.range}, which Renovate (run by the scripts tests) needs`, `Use the newest ${need.minMajor}.x; see common failure renovate-node-version.`)];
    }
    return [];
  };
  return (await Promise.all(tools.map(check))).flat();
}

async function dockerProbe({ step }, { runner, signal }) {
  try {
    await runner('docker', ['version', '--format', '{{.Server.Version}}'], { signal });
    return [];
  } catch (error) {
    if (missing(error)) return [finding('docker', 'stop', step, 'docker is not installed', 'Install Docker Desktop and start it.')];
    return [finding('docker', 'stop', step, 'the Docker daemon is not reachable', 'Start Docker Desktop, wait until it reports running, and rerun.')];
  }
}

// The k3d node's disk, shared by the up-front probe and by cluster-verify's checks at each stage.
export function diskVerdict(output, stage, node = K3D_NODE) {
  const [, blocks, , available] = output.trim().split('\n').at(-1).trim().split(/\s+/);
  const total = Number(blocks);
  const free = Number(available);
  if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(free) || free > total) {
    throw new Error(`could not read Docker disk space ${stage} from ${node}`);
  }
  const percent = (Math.max(0, free) * 100) / total;
  if (percent < MIN_DOCKER_FREE_PERCENT) {
    const shown = (Math.floor(percent * 100) / 100).toFixed(2);
    throw Object.assign(
      new Error(
        `Docker disk ${stage}: ${shown}% free, ${MIN_DOCKER_FREE_PERCENT}% required. ` +
          'Free up space by removing unused Docker images or containers, or increase Docker’s disk limit, then retry make cluster-verify.',
      ),
      { low: true },
    );
  }
  return percent;
}

async function diskProbe({ step }, { runner, signal }) {
  let output;
  try {
    ({ stdout: output } = await runner('docker', ['exec', K3D_NODE, 'df', '-kP', '/var/lib/kubelet'], { signal }));
  } catch (error) {
    return [finding('docker-disk', 'warn', step, `could not read the disk of ${K3D_NODE}: ${firstLine(error)}`, 'Start the cluster if it should run.', { unchecked: true })];
  }
  try {
    diskVerdict(output, 'now');
    return [];
  } catch (error) {
    if (!error.low) return [finding('docker-disk', 'warn', step, error.message, 'Run make doctor.', { unchecked: true })];
    const [observation, ...advice] = error.message.split('. ');
    return [finding('docker-disk', 'stop', step, observation, advice.join('. '))];
  }
}

async function certificatesProbe(request, ctx) {
  const exec = async (cmd, args) => (await ctx.runner(cmd, args, { signal: ctx.signal })).stdout;
  const certificates = ctx.certificates ?? ((options) => checkCertificates(options.context, options.exec));
  const { workloads, unchecked } = await checkedCertificates(() => certificates({ context: request.context, exec }));
  const uses = usedWorkloads({ apps: request.apps, browser: request.browser, all: request.all });
  const found = workloads.map((w) => {
    const observation = `${w.name}: Istio workload certificate expired ${w.expires}`;
    if (!uses(w.name)) return finding('mesh-certificates', 'warn', 'a workload this run does not use', observation, `Not used by this run; recreate it with: ${w.command}`);
    const app = APP_WORKLOAD.exec(w.name)?.[1];
    const step = request.step ?? (app ? `deploy ${app}` : 'the Testkube e2e workflows, which reach it through the browser');
    return finding('mesh-certificates', 'stop', step, observation, `Recreate it: ${w.command}`);
  });
  const notRun = unchecked.map((line) => finding('mesh-certificates', 'warn', 'the certificate check', `could not check ${line}`, 'Run make cluster-status.', { unchecked: true }));
  return [...found, ...notRun];
}

const PROBES = { tools: toolsProbe, docker: dockerProbe, 'docker-disk': diskProbe, 'mesh-certificates': certificatesProbe };

// ---- running a plan ----

const defaultRunner = (cmd, args, { signal } = {}) => promisify(execFile)(cmd, args, { encoding: 'utf8', signal, maxBuffer: 64 * 1024 * 1024 });

function onPath(name) {
  return (process.env.PATH ?? '').split(delimiter).some((dir) => {
    try {
      accessSync(join(dir, name), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

function currentBranch(root = ROOT) {
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return branch === 'HEAD' ? 'detached' : branch;
  } catch {
    return 'unknown';
  }
}

const LABEL = { stop: 'prerequisite failed', warn: 'warning' };

export function formatFinding(command, f) {
  const label = f.unchecked ? 'could not check' : LABEL[f.severity];
  const clause = f.severity === 'stop' ? `Stops: ${f.step}. ` : `Affects: ${f.step}. `;
  return `${command}: ${label} (${f.probe}): ${f.observation}. ${clause}Next: ${f.next}`;
}

const resultOf = (findings) =>
  findings.some((f) => f.severity === 'stop') ? 'stopped' : findings.some((f) => f.unchecked) ? 'unchecked' : findings.length > 0 ? 'warned' : 'ok';

// One probe, bounded by its deadline: a probe that does not answer in time is unchecked, not failed.
async function runProbe(request, ctx, deadlineMs) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve([finding(request.probe, 'warn', request.step ?? request.probe, `${request.probe} did not answer within ${deadlineMs} ms`, 'Run make doctor to check it on its own.', { unchecked: true })]);
    }, deadlineMs);
  });
  const started = Date.now();
  const probe = PROBES[request.probe](request, { ...ctx, signal: controller.signal }).catch((error) => [
    finding(request.probe, 'warn', request.step ?? request.probe, `could not run: ${firstLine(error)}`, 'Run make doctor.', { unchecked: true }),
  ]);
  const findings = await Promise.race([probe, deadline]);
  clearTimeout(timer);
  return { probe: request.probe, findings, ms: Date.now() - started };
}

// Runs every probe of the plan at once, prints each finding, and logs one line per probe.
export async function runPrerequisites(plan, options = {}) {
  const command = options.command ?? plan.command;
  const deadlineMs = options.deadlineMs ?? (Number(process.env.OSAAN_PREREQUISITE_DEADLINE_MS) || DEADLINE_MS[plan.mode]);
  const ctx = {
    runner: options.runner ?? defaultRunner,
    which: options.which ?? onPath,
    certificates: options.certificates,
  };
  const print = options.print ?? ((text) => console.error(text));
  const record = options.record ?? appendTrial;
  const branch = options.branch ?? currentBranch();
  const ran = await Promise.all(plan.requests.map((request) => runProbe(request, ctx, deadlineMs)));
  const probes = [];
  for (const { probe, findings, ms } of ran) {
    let chars = 0;
    for (const f of findings) {
      const text = formatFinding(command, f);
      chars += text.length;
      print(text);
    }
    const result = resultOf(findings);
    probes.push({ probe, result, ms, chars });
    try {
      record({ task: TASK, id: `${command}.${probe}`, branch, ms, chars, result });
    } catch {
      // A line that cannot be written never changes the run's result.
    }
  }
  const findings = ran.flatMap((r) => r.findings);
  return { stopped: findings.some((f) => f.severity === 'stop'), findings, probes };
}

// The check a command calls before its first expensive step: true when the run may go on.
// CI runners declare their own toolchain, and a failure of the check itself never stops a run.
export async function preflight(plan, options = {}) {
  if (process.env.CI || plan.requests.length === 0) return true;
  try {
    const { stopped } = await runPrerequisites(plan, options);
    if (stopped) (options.print ?? console.error)(`${plan.command}: nothing was started. Fix what failed above and rerun.`);
    return !stopped;
  } catch {
    return true;
  }
}

// For a check that cluster-verify repeats at each stage: one trial line, never a failure of its own.
export function logProbe({ command, probe, ms, chars, result }) {
  try {
    appendTrial({ task: TASK, id: `${command}.${probe}`, branch: currentBranch(), ms, chars, result });
  } catch {
    // Logging never changes a result.
  }
}
