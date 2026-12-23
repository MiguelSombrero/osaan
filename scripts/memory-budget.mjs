#!/usr/bin/env node
// Jobs and Testkube runs are not counted: they come and go in the share left over.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { applicationsIn } from './lib/applications.mjs';
import { isMainScript } from './lib/main-script.mjs';
import { mapLimit } from './lib/map-limit.mjs';
import { renderSource } from './lib/render.mjs';
import { parseManifests } from './lib/yaml.mjs';
import { RELEASE_FILE, parseRelease } from './release.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Decided by the PO.
export const BUDGET_SHARE = 0.75;

// k3d 5.9.0 writes the fake /proc/meminfo in units of 1000.
export const KUBELET_REPORTS_EXTRA = 1.024;

const MIB = 1024 ** 2;
const GIB = 1024 ** 3;

// Anything else that renders to nothing is a mistake.
export const NO_PODS = {
  'gateway-api-crds': 'CustomResourceDefinitions from an external repository',
  secrets: 'Secrets only, decrypted by KSOPS with an age key that is not in the repository',
  'staging-routes': 'HTTPRoutes only',
  'staging-secrets': 'Secrets only, decrypted by KSOPS with an age key that is not in the repository',
};

const SUFFIXES = {
  n: 1e-9, u: 1e-6, m: 1e-3, '': 1,
  k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18,
  Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, Pi: 1024 ** 5, Ei: 1024 ** 6,
};

export function parseQuantity(value) {
  if (typeof value === 'number') return value;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:([eE][+-]?\d+)|(Ki|Mi|Gi|Ti|Pi|Ei|[numkMGTPE]?))$/.exec(String(value).trim());
  if (!match) throw new Error(`not a Kubernetes quantity: ${JSON.stringify(value)}`);
  const [, number, exponent, suffix] = match;
  return Number(number + (exponent ?? '')) * SUFFIXES[suffix ?? ''];
}

export function nodeAllocatableBytes(setupScript) {
  const flag = (pattern, what) => {
    const match = pattern.exec(setupScript);
    if (!match) throw new Error(`setup-cluster.sh no longer sets ${what}; the memory budget reads it from there`);
    return match;
  };
  const limit = parseQuantity(`${flag(/--servers-memory\s+(\d+)m\b/, '--servers-memory')[1]}Mi`);
  const evict = parseQuantity(flag(/eviction-hard=[^'\s]*memory\.available<(\d+[A-Za-z]*)/, 'a memory.available eviction threshold')[1]);
  const reserved = parseQuantity(flag(/system-reserved=memory=(\d+[A-Za-z]*)/, 'system-reserved memory')[1]);
  if (/--agents\b/.test(setupScript) || /--servers\s+(?!1\b)\d+/.test(setupScript)) {
    throw new Error('setup-cluster.sh creates more than one node; teach scripts/memory-budget.mjs to count the nodes');
  }
  return limit * KUBELET_REPORTS_EXTRA - reserved - evict;
}

export const NODES = 1;

// For charts that check the Kubernetes version.
export const kubeVersion = (setupScript) => /rancher\/k3s:(v\d+\.\d+\.\d+)/.exec(setupScript)?.[1];

// An unset request defaults to the limit, as in Kubernetes.
export function containerRequest(container) {
  const value = container.resources?.requests?.memory ?? container.resources?.limits?.memory;
  return value === undefined ? null : parseQuantity(value);
}

// As the scheduler counts it. An init container without a request is not
// reported: it runs for seconds.
export function podMemory(podSpec) {
  const missing = [];
  const request = (container, longRunning) => {
    const bytes = containerRequest(container);
    if (bytes === null && longRunning) missing.push(container.name);
    return bytes ?? 0;
  };
  let sidecars = 0;
  let initPeak = 0;
  for (const init of podSpec.initContainers ?? []) {
    if (init.restartPolicy === 'Always') sidecars += request(init, true);
    else initPeak = Math.max(initPeak, sidecars + request(init, false));
  }
  const apps = (podSpec.containers ?? []).reduce((sum, container) => sum + request(container, true), 0);
  return { bytes: Math.max(initPeak, sidecars + apps), missing };
}

const pod = (kind, name, replicas, spec) => ({ kind, name, replicas, ...podMemory(spec) });

const operatorPod = (doc, replicas) => pod(doc.kind, doc.metadata.name, replicas, { containers: [{ name: doc.kind, resources: doc.spec?.resources }] });

// Istiod's injector ConfigMap carries its values, chart defaults included.
export function gatewayResources(docs) {
  const injector = docs.find((d) => d.kind === 'ConfigMap' && d.metadata.name === 'istio-sidecar-injector');
  if (!injector) return {};
  const { global } = JSON.parse(injector.data.values);
  return { istio: global.proxy?.resources, 'istio-waypoint': global.waypoint?.resources };
}

export function podsOf(docs, { nodes = NODES, gateways = {} } = {}) {
  const pods = [];
  for (const doc of docs) {
    const { kind, metadata, spec } = doc;
    if (kind === 'Deployment' || kind === 'StatefulSet') {
      pods.push(pod(kind, metadata.name, spec.replicas ?? 1, spec.template.spec));
    } else if (kind === 'DaemonSet') {
      pods.push(pod(kind, metadata.name, nodes, spec.template.spec));
    } else if (kind === 'Cluster' && doc.apiVersion?.startsWith('postgresql.cnpg.io/')) {
      pods.push(operatorPod(doc, spec.instances ?? 1));
    } else if (kind === 'Keycloak' && doc.apiVersion?.startsWith('k8s.keycloak.org/')) {
      pods.push(operatorPod(doc, spec.instances ?? 1));
    } else if (kind === 'RabbitmqCluster' && doc.apiVersion?.startsWith('rabbitmq.com/')) {
      pods.push(operatorPod(doc, spec.replicas ?? 1));
    } else if (kind === 'Gateway' && spec?.gatewayClassName in gateways) {
      pods.push(pod(kind, metadata.name, 1, { containers: [{ name: 'istio-proxy', resources: gateways[spec.gatewayClassName] }] }));
    }
  }
  return pods;
}

export function evaluate(apps, allocatable, share = BUDGET_SHARE) {
  const budget = allocatable * share;
  const problems = [];
  let total = 0;
  const rows = Object.entries(apps).map(([app, pods]) => {
    let bytes = 0;
    for (const p of pods) {
      bytes += p.bytes * p.replicas;
      if (p.missing.length > 0) problems.push(`${app}: ${p.kind} ${p.name} declares no memory request for ${p.missing.join(', ')}`);
    }
    total += bytes;
    return { app, pods: pods.reduce((n, p) => n + p.replicas, 0), bytes };
  });
  if (total > budget) {
    problems.push(`declared memory requests are ${mib(total)} of the ${mib(budget)} budget (${percent(budget / allocatable)} of the node's ${mib(allocatable)} allocatable); lower a request or remove a component`);
  }
  return { rows, total, budget, problems };
}

const mib = (bytes) => `${Math.round(bytes / MIB)} Mi`;
const percent = (ratio) => `${(ratio * 100).toFixed(0)}%`;

export function report({ rows, total, budget }, allocatable) {
  const width = Math.max(...rows.map((r) => r.app.length));
  const lines = rows.filter((r) => r.pods > 0).sort((a, b) => b.bytes - a.bytes)
    .map((r) => `  ${r.app.padEnd(width)}  ${String(r.pods).padStart(2)} pod${r.pods === 1 ? ' ' : 's'}  ${mib(r.bytes).padStart(9)}`);
  lines.push(`  ${'total'.padEnd(width)}  ${' '.repeat(6)}  ${mib(total).padStart(9)}  = ${(total / GIB).toFixed(2)} GiB, ${percent(total / allocatable)} of ${(allocatable / GIB).toFixed(1)} GiB allocatable (budget ${percent(budget / allocatable)}, ${mib(budget)})`);
  return lines.join('\n');
}

// The documents of each Application, by its name.
const renderAll = async (applications, options) => Object.fromEntries(
  await mapLimit(applications, async ({ metadata: { name }, spec }) => [name, await renderSource(spec.source, { namespace: spec.destination.namespace, name, ...options })]));

// A CI checkout has no tags; offline, a tag already here is used.
const fetchTag = (version) =>
  promisify(execFile)('git', ['fetch', '--quiet', '--no-tags', 'origin', `refs/tags/${version}:refs/tags/${version}`], { cwd: ROOT }).catch(() => {});

async function publishedStaging(documents, release, kube) {
  const root = mkdtempSync(join(tmpdir(), 'memory-budget-release-'));
  try {
    const files = ['apps.json', 'charts/osaan-app', 'environments/osaan-dev/app-defaults',
      'environments/osaan-dev/values', 'environments/osaan-staging/values'];
    const archive = execFileSync('git', ['archive', `refs/tags/${release.version}`, ...files], { cwd: ROOT, maxBuffer: 512 * MIB, stdio: ['ignore', 'pipe', 'pipe'] });
    execFileSync('tar', ['-xf', '-', '-C', root], { input: archive, stdio: ['pipe', 'ignore', 'pipe'] });
    const read = (_, path) => path === RELEASE_FILE ? release : JSON.parse(readFileSync(join(root, path), 'utf8'));
    return await renderAll(applicationsIn(documents, { read }), { root, kube });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export async function main() {
  const setup = readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8');
  const allocatable = nodeAllocatableBytes(setup);
  const dir = join(ROOT, 'argocd/apps');
  const documents = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => parseManifests(readFileSync(join(dir, f), 'utf8')));
  const kube = kubeVersion(setup);
  const stagingSets = documents.filter((doc) => doc.kind === 'ApplicationSet' && doc.metadata.name === 'osaan-staging-apps');
  const staged = applicationsIn(stagingSets);
  const stagedNames = new Set(staged.map(({ metadata }) => metadata.name));
  const applications = [...applicationsIn(documents.filter((doc) => !stagingSets.includes(doc))), ...staged];
  const known = new Set(applications.map(({ metadata }) => metadata.name));
  const stale = Object.keys(NO_PODS).filter((name) => !known.has(name));
  if (stale.length > 0) throw new Error(`NO_PODS lists ${stale.join(', ')}, which no Application declares`);
  const releaseFile = join(ROOT, RELEASE_FILE);
  const release = existsSync(releaseFile) ? parseRelease(readFileSync(releaseFile, 'utf8')) : null;
  // Runs beside the rendering: it takes as long.
  const tagFetched = release && fetchTag(release.version);
  const rendered = await renderAll(applications.filter(({ metadata }) => !(metadata.name in NO_PODS)), { kube });
  // A Gateway's proxy is sized by istiod, which another Application installs.
  const gateways = gatewayResources(Object.values(rendered).flat());
  const apps = Object.fromEntries(Object.entries(rendered).map(([name, docs]) => [name, podsOf(docs, { gateways })]));
  const budgets = [];
  if (release) {
    await tagFetched;
    const staging = await publishedStaging(stagingSets, release, kube);
    const current = Object.fromEntries(Object.entries(apps).filter(([name]) => !stagedNames.has(name)));
    for (const [name, manifests] of Object.entries(staging)) current[name] = podsOf(manifests, { gateways });
    budgets.push([`Running staging release ${release.version}`, current]);
    budgets.push(['Including the next staging deployment', { ...current, ...apps }]);
  } else {
    budgets.push(['Including the first staging deployment', apps]);
  }
  const problems = new Set();
  for (const [label, workloads] of budgets) {
    const result = evaluate(workloads, allocatable);
    console.log(`${label}:
${report(result, allocatable)}`);
    for (const problem of result.problems) problems.add(problem);
  }
  for (const problem of problems) console.error(`✗ ${problem}`);
  return problems.size === 0 ? 0 : 1;
}

if (isMainScript(import.meta.url)) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exitCode = 1;
  }
}
