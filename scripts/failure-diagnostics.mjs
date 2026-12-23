// Says what a failed step of `make verify` or `make cluster-verify` shows about its cause: a known
// failure of docs/common-failures.md that this run's own evidence supports, or what is missing to
// tell. Read-only: it repairs and reruns nothing, and never changes the command's result.
//
// A cluster step is diagnosed before cluster-verify restores anything, from the Testkube execution
// the step started (by the ID Testkube's CLI printed), the gateway's log of that time and a few facts about
// routes, pods, namespaces and certificates. All of it ends after DEADLINE_MS; what has not
// answered by then is unchecked. Reports are built from counts and checked names, never from raw
// output, which may hold credentials.
//
// ~/.osaan/failed-steps keeps the output of the last failed steps, and one record per step that
// still fails, so that its first passing rerun can log how long recovery took (trial-log.mjs).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { failureStatuses } from './check-common-failures.mjs';
import { checkCertificates, checkedCertificates } from './cluster-status.mjs';
import { CONTEXT } from './lib/cluster.mjs';
import { stepOutput } from './lib/step-output.mjs';
import { currentBranch } from './prerequisites.mjs';
import { executionPath } from './testkube-api.mjs';
import { appendTrial } from './trial-log.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TASK = '10-13';
const DEADLINE_MS = 10_000;
const KEPT_LOGS = 20;
const PENDING_DAYS = 14;
const AMBIENT = 'istio.io/dataplane-mode';
const GATEWAY_WORKLOAD = 'istio-system/deploy/istio-ingressgateway';
const DEV_HOST = /^[a-z0-9-]+\.dev\.test$/;
const SCRIPT_PATH = /^\/_next\/static\/[\w./~-]+$/;

// The execution `testkube run --watch` says it started, never the workflow's latest one.
export function startedExecution(output) {
  const id = /^Execution ID:\s+([0-9a-f]{24})\s*$/m.exec(output)?.[1];
  return id ? { id, name: /^Execution name:\s+([a-z0-9-]+)\s*$/m.exec(output)?.[1] ?? id } : null;
}

// ---- facts: what the cluster answers, reduced to what the rules compare ----

const items = (stdout) => JSON.parse(stdout).items;
const time = (value) => (value ? Date.parse(value) : NaN);

// The 503s the gateway answered on a dev host within the window.
export function gatewayErrors(log, { from, to }) {
  return log.split('\n').flatMap((line) => {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return [];
    }
    const host = String(entry?.authority ?? '').replace(/:\d+$/, '');
    const at = time(entry?.start_time);
    if (entry?.response_code !== 503 || !DEV_HOST.test(host) || !(at >= from && at <= to)) return [];
    return [{
      host,
      script: SCRIPT_PATH.test(entry.path) ? entry.path : null,
      terminated: String(entry.response_flags).split(',').includes('UC'),
      certificateExpired: /certificate has expired/i.test(entry.upstream_transport_failure_reason ?? ''),
    }];
  });
}

const routesOf = (list) => {
  const routes = new Map();
  for (const { metadata, spec } of list) {
    const backends = (spec.rules ?? []).flatMap((rule) => rule.backendRefs ?? []).map((b) => ({ namespace: b.namespace ?? metadata.namespace, service: b.name, port: b.port }));
    for (const host of spec.hostnames ?? []) routes.set(host, [...(routes.get(host) ?? []), ...backends]);
  }
  return routes;
};

const podsOf = (list) => list.map(({ metadata, status }) => ({
  namespace: metadata.namespace,
  name: metadata.name,
  ready: (status?.conditions ?? []).some((c) => c.type === 'Ready' && c.status === 'True'),
  startedAt: Math.max(0, ...(status?.containerStatuses ?? []).map((c) => time(c.state?.running?.startedAt) || 0)),
}));

const ambientOf = (list) => list.filter((n) => n.metadata.labels?.[AMBIENT] === 'ambient').map((n) => n.metadata.name);

// The namespaces a manifest puts in the mesh. The YAML package loads only here: `make verify`
// starts before it is installed.
export async function ambientNamespaces(text) {
  const { documentsOf } = await import('./lib/yaml.mjs');
  return documentsOf(text).flatMap((document) => {
    if (document?.kind === 'Namespace') return document.metadata.labels?.[AMBIENT] === 'ambient' ? [document.metadata.name] : [];
    const spec = document?.kind === 'ApplicationSet' ? document.spec?.template?.spec : document?.spec;
    return spec?.syncPolicy?.managedNamespaceMetadata?.labels?.[AMBIENT] === 'ambient' ? [spec.destination.namespace] : [];
  });
}

const defaultRunner = (cmd, args, { signal } = {}) =>
  promisify(execFile)(cmd, args, { cwd: ROOT, encoding: 'utf8', signal, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 });

function reader({ runner, certificates, signal }) {
  const run = async (cmd, args) => (await runner(cmd, args, { signal })).stdout;
  const kubectl = (...args) => run('kubectl', ['--context', CONTEXT, ...args]);
  return {
    execution: async ({ id }) => {
      const execution = JSON.parse(await kubectl('get', '--raw', executionPath(id)));
      if (execution.id !== id) throw new Error('another execution answered');
      const { status, startedAt, finishedAt } = execution.result ?? {};
      return { status: /^[a-z]+$/.test(status) ? status : 'unknown', from: time(startedAt), to: time(finishedAt) };
    },
    gateway: async ({ from, to }) =>
      gatewayErrors(await kubectl('-n', 'istio-system', 'logs', 'deploy/istio-ingressgateway', `--since-time=${new Date(from).toISOString()}`), { from, to }),
    direct: async ({ namespace, service, port }, path) => {
      await kubectl('get', '--raw', `/api/v1/namespaces/${namespace}/services/${service}:${port}/proxy${path}`);
      return true;
    },
    routes: async () => routesOf(items(await kubectl('get', 'httproutes', '-A', '-o', 'json'))),
    pods: async () => podsOf(items(await kubectl('get', 'pods', '-A', '-o', 'json'))),
    ambient: async () => ambientOf(items(await kubectl('get', 'namespaces', '-o', 'json'))),
    // What ArgoCD applies is dev, not this checkout.
    declared: async () => {
      const files = (await run('git', ['grep', '-l', AMBIENT, 'origin/dev', '--', 'argocd', 'environments'])).trim().split('\n');
      const found = await Promise.all(files.map(async (file) => ambientNamespaces(await run('git', ['show', file]))));
      return found.flat();
    },
    certificates: async () => {
      const { workloads, unchecked } = await checkedCertificates(() => (certificates ?? checkCertificates)(CONTEXT, run));
      if (unchecked.length > 0 && workloads.length === 0) throw new Error('certificates unchecked');
      return workloads.map((w) => w.name);
    },
  };
}

// Fills `facts` as answers come, so that a deadline leaves those it has. A fact without an
// answer stays undefined: unchecked.
async function gather(facts, read, { execution, startedAt, now }) {
  const keep = (name, promise) => promise.then((value) => (facts[name] = value), () => undefined);
  const gateway = async () => {
    const run = execution ? await keep('execution', read.execution(execution)) : undefined;
    // The execution's own times come from the clock the gateway logs by, which may differ from the Mac's.
    facts.window = { from: run?.from || startedAt, to: run?.to || now() };
    const records = await keep('gateway', read.gateway(facts.window));
    const failed = records?.find((r) => r.script && r.terminated);
    const backend = failed && (await routes)?.get(failed.host)?.[0];
    if (backend) await keep('direct', read.direct(backend, failed.script).catch(() => false));
  };
  const routes = keep('routes', read.routes());
  await Promise.all([gateway(), routes, ...['pods', 'ambient', 'declared', 'certificates'].map((name) => keep(name, read[name]()))]);
}

// ---- rules: each answers { evidence, recheck } when this run supports it, or { missing } ----

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const unchecked = (what) => ({ missing: `${what} could not be read in time` });

const servedBy = ({ namespace, service }) => {
  const name = service.replace(/-(service|svc)$/, '');
  return (workload) =>
    [`${namespace}/deploy/${service}-dep`, `${namespace}/deploy/${service}`, `${namespace}/deploy/${name}-dep`].includes(workload) ||
    (workload.startsWith(`${namespace}/pod/${name}-`) && /^\d+$/.test(workload.slice(`${namespace}/pod/${name}-`.length)));
};
const podOf = ({ namespace, service }) => (pod) => pod.namespace === namespace && pod.name.startsWith(`${service}-`);
const gatewayPods = (pods) => pods.filter((p) => p.namespace === 'istio-system' && p.name.startsWith('istio-ingressgateway-')).map((p) => p.name);

// What a passing rerun says of a cause that was seen in `before`, of which `left` are still there.
const outcome = (before, left) => (left.length === 0 ? 'confirmed' : left.length === before.length ? 'wrong' : 'unconfirmed');

const CLUSTER_RULES = {
  'mesh-certificate-expiry': {
    next: 'run make cluster-status, which lists each workload whose certificate has expired and how to recreate it.',
    match({ certificates, gateway }, { backends }) {
      const logged = (gateway ?? []).filter((r) => r.certificateExpired).length;
      const onPath = (certificates ?? []).filter((w) => w === GATEWAY_WORKLOAD || backends.some((b) => servedBy(b)(w)));
      if (logged > 0 || onPath.length > 0) {
        const evidence = [];
        if (logged > 0) evidence.push(`the gateway logged "certificate has expired" for ${plural(logged, '503')} of this run`);
        if (onPath.length > 0) evidence.push(`expired certificate on the failing path: ${onPath.join(', ')}`);
        return { evidence, recheck: { workloads: onPath } };
      }
      if (!certificates) return unchecked('the workload certificates');
      if (!gateway) return unchecked('the gateway log');
      return { missing: 'no expired certificate on the failing path, and none in the gateway log of this run' };
    },
    async recheck({ workloads }, read) {
      if (workloads.length === 0) return 'unconfirmed';
      const expired = await read.certificates();
      return outcome(workloads, workloads.filter((w) => expired.includes(w)));
    },
  },
  'gateway-script-503': {
    next: 'request a script under /_next/static/ through https://osaan.dev.test: a 503 there, while the UI serves it directly, calls for the fix in the log.',
    match({ gateway, direct, pods, window }, { routes }) {
      if (!gateway) return unchecked('the gateway log');
      const scripts = gateway.filter((r) => r.script && r.terminated && !r.certificateExpired);
      if (scripts.length === 0) return { missing: 'no script request of this run got a 503 with the upstream connection terminated' };
      const backend = routes?.get(scripts[0].host)?.[0];
      if (!backend || !pods || direct === undefined) return unchecked('the UI behind the gateway');
      if (!direct) return { missing: 'the UI does not serve the script directly either, so the gateway is not the cause' };
      const serving = pods.filter(podOf(backend));
      if (serving.length === 0 || serving.some((p) => !p.ready || p.startedAt >= window.from)) {
        return { missing: 'a UI pod is not ready or started during the run, so a rollout (e2e-during-rollout) fits as well' };
      }
      return {
        evidence: [`${plural(scripts.length, 'script request')} got a 503 at the gateway with the upstream connection terminated, and the UI serves the script directly`],
        recheck: { gatewayPods: gatewayPods(pods) },
      };
    },
    // The fix restarts the gateway; without that, a pass says nothing about the cause.
    async recheck({ gatewayPods: before }, read) {
      const now = gatewayPods(await read.pods());
      return now.length > 0 && !now.some((name) => before.includes(name)) ? 'confirmed' : 'unconfirmed';
    },
  },
  'mesh-label-survives-revert': {
    next: `compare the ${AMBIENT} label in kubectl --context ${CONTEXT} get namespaces --show-labels with what dev declares.`,
    match({ ambient, declared, routes }, { backends }) {
      if (!routes) return unchecked('the gateway routes');
      if (!ambient) return unchecked('the namespace labels');
      if (!declared) return unchecked('what origin/dev declares');
      const left = [...new Set(backends.map((b) => b.namespace))].filter((n) => ambient.includes(n) && !declared.includes(n));
      if (left.length === 0) return { missing: 'no failing namespace carries a mesh label that origin/dev does not declare' };
      return { evidence: [`in the mesh by a label that origin/dev does not declare: ${left.join(', ')}`], recheck: { namespaces: left } };
    },
    async recheck({ namespaces }, read) {
      const [ambient, declared] = await Promise.all([read.ambient(), read.declared()]);
      return outcome(namespaces, namespaces.filter((n) => ambient.includes(n) && !declared.includes(n)));
    },
  },
};

const LOCAL_RULES = {
  'mockito-sandbox-attach': {
    next: 'rerun the step outside the sandbox, with permission to attach to the test JVM.',
    match: (output) =>
      output.includes('Could not self-attach to current VM using external process')
        ? { evidence: ['Mockito could not attach to its own JVM'], recheck: null }
        : null,
  },
};

const RULES = { ...LOCAL_RULES, ...CLUSTER_RULES };

const HOST_503 = /\b([a-z0-9-]+\.dev\.test)\S* returned 503\b/g;
const ANY_503 = /\breturned 503\b|\bstatus(?: code)?:? 503\b|\bHTTP(?:\/[\d.]+)? 503\b|\bReceived:\s+503\b|answered \[[^\]]*\b503\b|\b503 Service Unavailable\b/i;

// `facts` is null for a step that did not go through the gateway.
export function diagnose({ output, facts, statuses }) {
  const supported = [];
  const missing = [];
  const consider = (id, found) => {
    // The log decides which failures are known, and how sure their cause is.
    if (!statuses.has(id)) return;
    if (found?.evidence) supported.push({ id, status: statuses.get(id), next: RULES[id].next, ...found });
    else if (found) missing.push(`${id}: ${found.missing}`);
  };
  for (const [id, rule] of Object.entries(LOCAL_RULES)) consider(id, rule.match(output));
  if (facts) {
    const hosts = new Set([...output.matchAll(HOST_503)].map((m) => m[1]));
    for (const { host } of facts.gateway ?? []) hosts.add(host);
    if (hosts.size > 0 || ANY_503.test(output)) {
      const backends = [...hosts].flatMap((host) => facts.routes?.get(host) ?? []);
      for (const [id, rule] of Object.entries(CLUSTER_RULES)) consider(id, rule.match(facts, { backends, routes: facts.routes }));
    } else if (!facts.gateway) {
      missing.push('unchecked: the gateway log of this run could not be read in time');
    }
  }
  if (supported.length === 1) return { found: supported[0], missing: [] };
  return { found: null, missing: [...supported.map((s) => `${s.id}: supported, but so is another cause`), ...missing] };
}

function format({ found, missing }, { step, log, execution, facts, logRead }) {
  const lines = [`failed step: ${step}`];
  if (log) lines.push(`output kept in ${log}`);
  if (execution) lines.push(facts?.execution ? `execution ${execution.name} (${facts.execution.status})` : `execution ${execution.name} (unchecked: it could not be read)`);
  if (found) {
    lines.push(`diagnosis: ${found.id} (cause ${found.status} in docs/common-failures.md)`);
    lines.push(...found.evidence.map((e) => `evidence: ${e}`), `next check: ${found.next}`);
    return lines;
  }
  if (!logRead) lines.push('no diagnosis: docs/common-failures.md could not be read');
  else if (missing.length > 0) lines.push('no diagnosis is supported. Missing:', ...missing.map((m) => `  ${m}`));
  else lines.push('no diagnosis: no known failure matches this run’s evidence');
  if (facts?.gateway?.length > 0 || missing.length > 1) {
    lines.push(`next check: read response_flags and upstream_transport_failure_reason of the 503s in kubectl --context ${CONTEXT} -n istio-system logs deploy/istio-ingressgateway --since=30m`);
  } else {
    lines.push('next check: search docs/common-failures.md for the first error in the kept output.');
  }
  return lines;
}

// ---- what outlives the run ----

const outsideRepository = () => join(homedir(), '.osaan', 'failed-steps');

function prune(dir, now) {
  const files = (end) => readdirSync(dir).filter((f) => f.endsWith(end)).sort();
  for (const file of files('.log').slice(0, -KEPT_LOGS)) rmSync(join(dir, file), { force: true });
  for (const file of files('.json')) {
    if (now - statSync(join(dir, file)).mtimeMs > PENDING_DAYS * 24 * 60 * 60 * 1000) rmSync(join(dir, file), { force: true });
  }
}

function readStatuses() {
  try {
    return failureStatuses(readFileSync(join(ROOT, 'docs', 'common-failures.md'), 'utf8'));
  } catch {
    return null;
  }
}

const quietly = async (fn) => {
  try {
    return await fn();
  } catch {
    // A diagnostic never changes the result of what it looks at.
    return null;
  }
};

// Follows a command's steps: `started` before each, then `passed` or `failed`. CI keeps its own
// logs and starts every run on a new machine, so nothing is diagnosed or kept there.
export function commandDiagnostics({
  command,
  enabled = !process.env.CI,
  dir = outsideRepository(),
  interrupted = () => false,
  branch,
  runner = defaultRunner,
  certificates,
  record = appendTrial,
  now = Date.now,
}) {
  const output = stepOutput();
  let step = null;
  let startedAt = 0;
  const branchName = () => (branch ??= currentBranch());
  // One record per step of this checkout and branch.
  const pendingFile = () => join(dir, `${createHash('sha256').update([ROOT, branchName(), command, step].join('\0')).digest('hex').slice(0, 24)}.json`);
  const readPending = () => (existsSync(pendingFile()) ? JSON.parse(readFileSync(pendingFile(), 'utf8')) : null);

  // Runs `work` with a cluster reader until it ends, the deadline passes or the user interrupts.
  async function bounded(work) {
    const controller = new AbortController();
    let timer;
    let poll;
    const stop = new Promise((resolve) => {
      timer = setTimeout(resolve, DEADLINE_MS);
      poll = setInterval(() => interrupted() && resolve(), 100);
    });
    try {
      return await Promise.race([work(reader({ runner, certificates, signal: controller.signal })), stop]);
    } finally {
      clearTimeout(timer);
      clearInterval(poll);
      controller.abort();
    }
  }

  function keepOutput(at) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const name = `${new Date(at).toISOString().replace(/\D/g, '')}-${process.pid}-${command}.log`;
    writeFileSync(join(dir, name), output.text(), { mode: 0o600 });
    prune(dir, at);
    return dir === outsideRepository() ? `~/.osaan/failed-steps/${name}` : name;
  }

  return {
    output,
    started(label) {
      step = label;
      startedAt = now();
      output.begin();
    },

    // The report's lines, or null when nothing was diagnosed. `gateway`: the step went through it.
    async failed(error, { gateway = false } = {}) {
      if (!enabled || step === null || interrupted()) return null;
      return quietly(async () => {
        const at = now();
        if (error) output.write(`\n${error.message}\n`);
        const log = await quietly(() => keepOutput(at));
        const execution = gateway ? startedExecution(output.text()) : null;
        let facts = null;
        if (gateway) {
          const answers = {};
          await bounded((read) => gather(answers, read, { execution, startedAt, now }));
          if (interrupted()) return null;
          // A read that ends after the deadline must not change what the rules see.
          facts = { ...answers };
        }
        const statuses = readStatuses();
        const diagnosis = diagnose({ output: output.text(), facts, statuses: statuses ?? new Map() });
        const lines = format(diagnosis, { step, log, execution, facts, logRead: statuses !== null });
        const ms = now() - at;
        lines.push(`diagnosed in ${(ms / 1000).toFixed(1)} s`);
        const id = diagnosis.found?.id ?? 'unknown';
        record({ task: TASK, id: `${command}.${id}`, branch: branchName(), ms, chars: lines.join('\n').length, result: diagnosis.found ? 'supported' : 'inconclusive' });
        await quietly(() => {
          const before = readPending();
          // The first failure starts the clock, and a later failure without a diagnosis keeps the earlier one.
          const kept = !diagnosis.found && before ? before : { id, recheck: diagnosis.found?.recheck ?? null };
          writeFileSync(pendingFile(), JSON.stringify({ id: kept.id, recheck: kept.recheck, at: before?.at ?? at }), { mode: 0o600 });
        });
        return lines;
      });
    },

    // Silent. The first pass after a failure logs the recovery: `confirmed` when the cause that was
    // diagnosed is gone, `wrong` when it is still there, `unconfirmed` when only the pass is known.
    async passed() {
      if (!enabled || step === null) return;
      await quietly(async () => {
        const pending = readPending();
        if (!pending) return;
        const ms = now() - pending.at;
        const recheck = pending.recheck && RULES[pending.id]?.recheck;
        const result = recheck ? await quietly(() => bounded((read) => recheck(pending.recheck, read))) : null;
        rmSync(pendingFile(), { force: true });
        record({ task: TASK, id: `${command}.${pending.id}.recovery`, branch: branchName(), ms, chars: 0, result: result ?? 'unconfirmed' });
      });
    },
  };
}
