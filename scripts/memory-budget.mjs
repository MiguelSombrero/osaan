#!/usr/bin/env node
// The cluster's memory budget: adds up the memory requests that every ArgoCD
// Application declares, rendered from its chart and values, and fails when the
// total passes 75% of what the k3d node can allocate, or when a pod declares no
// request at all (the total would then be a guess).
//
// Usage: node scripts/memory-budget.mjs
//
// What it counts, one pod at a time: a Deployment's or StatefulSet's replicas,
// a DaemonSet's once per node, and the pods operators create from a custom
// resource (CloudNativePG Cluster, Keycloak, RabbitmqCluster, and the proxies
// Istio provisions for a Gateway). A pod needs the larger of its init
// containers and its app containers, as the scheduler counts it. Jobs, CronJobs
// and the pods Testkube starts per run are not counted: they come and go, and
// the 25% left over is what they run in.
//
// Rendering needs no cluster. Remote Helm charts are downloaded once, by
// `helm pull`, into a cache directory (OSAAN_CHART_CACHE, else
// ~/.cache/osaan-charts) keyed by chart and version, so a second run is
// offline; Kustomize bases that name remote files are cached the same way,
// keyed by the content of their directory. CI starts with an empty cache.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IMAGES_BRANCH } from './record-image-tags.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// The one number the PO decided: declared requests stay within this share of
// the node's allocatable memory, the observability stack included.
export const BUDGET_SHARE = 0.75;

// The kubelet in k3d reports its memory 2.4% above the container's limit:
// k3d 5.9.0 writes the fake /proc/meminfo in units of 1000 (see setup-cluster.sh).
export const KUBELET_REPORTS_EXTRA = 1.024;

const MIB = 1024 ** 2;
const GIB = 1024 ** 3;

// Applications that have no pod to count, each with the reason. Anything else
// that renders to nothing is a mistake and is not skipped silently.
export const NO_PODS = {
  'gateway-api-crds': 'CustomResourceDefinitions from an external repository',
  secrets: 'Secrets only, decrypted by KSOPS with an age key that is not in the repository',
};

// --- Quantities -----------------------------------------------------------

const SUFFIXES = {
  n: 1e-9, u: 1e-6, m: 1e-3, '': 1,
  k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18,
  Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, Pi: 1024 ** 5, Ei: 1024 ** 6,
};

// A Kubernetes quantity in bytes: `128Mi`, `1G`, `134217728`, `129e6`, `1.5Gi`.
export function parseQuantity(value) {
  if (typeof value === 'number') return value;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:([eE][+-]?\d+)|(Ki|Mi|Gi|Ti|Pi|Ei|[numkMGTPE]?))$/.exec(String(value).trim());
  if (!match) throw new Error(`not a Kubernetes quantity: ${JSON.stringify(value)}`);
  const [, number, exponent, suffix] = match;
  return Number(number + (exponent ?? '')) * SUFFIXES[suffix ?? ''];
}

// --- The node -------------------------------------------------------------

// What the node can allocate, from the flags setup-cluster.sh creates it with:
// the container's memory limit, as the kubelet reports it, less what it keeps
// for k3s (system-reserved) and the point where it starts to evict.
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

// The Kubernetes version k3s runs, for charts that check it.
export const kubeVersion = (setupScript) => /rancher\/k3s:(v\d+\.\d+\.\d+)/.exec(setupScript)?.[1];

// --- Pods -----------------------------------------------------------------

// A container's memory request; an unset request defaults to its limit.
export function containerRequest(container) {
  const value = container.resources?.requests?.memory ?? container.resources?.limits?.memory;
  return value === undefined ? null : parseQuantity(value);
}

// The memory the scheduler reserves for one pod, and the long-running
// containers that declare none: the larger of the app containers (plus the init
// containers that keep running beside them) and each init container that runs
// on its own first. An init container without a request counts as zero and is
// not reported: it runs for seconds, then its memory is free again.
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

// Pods an operator creates from a custom resource take their resources from its spec.
const operatorPod = (doc, replicas) => pod(doc.kind, doc.metadata.name, replicas, { containers: [{ name: doc.kind, resources: doc.spec?.resources }] });

// Istio provisions a Deployment for each Gateway of its classes, and gives its
// proxy the resources istiod's values name: `global.proxy.resources` for the
// `istio` class, `global.waypoint.resources` for `istio-waypoint`. Istiod's
// injector ConfigMap carries the values it runs with, chart defaults included.
export function gatewayResources(docs) {
  const injector = docs.find((d) => d.kind === 'ConfigMap' && d.metadata.name === 'istio-sidecar-injector');
  if (!injector) return {};
  const { global } = JSON.parse(injector.data.values);
  return { istio: global.proxy?.resources, 'istio-waypoint': global.waypoint?.resources };
}

// The pods of every counted resource in a rendered manifest.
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

// --- The budget -----------------------------------------------------------

// `apps` maps an Application's name to its pods. Problems: pods with a
// container that declares no memory request (reported by name, counted as
// zero), and a total above the budget.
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

// --- Parsing and rendering ------------------------------------------------

// Helm parses YAML here, as in scripts/test-support/read-yaml.mjs: no package
// is installed for scripts, and a multi-document stream is one helm run.
export function parseDocuments(text) {
  const decoder = mkdtempSync(join(tmpdir(), 'memory-budget-'));
  try {
    mkdirSync(join(decoder, 'templates'));
    writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
    writeFileSync(join(decoder, 'templates/documents.yaml'), [
      '{{- $documents := list -}}',
      '{{- range regexSplit "(?m)^---[ \\t]*$" .Values.text -1 -}}',
      '{{- $document := . | fromYaml -}}',
      '{{- if hasKey $document "Error" }}{{ fail (printf "invalid YAML: %s" $document.Error) }}{{ end -}}',
      '{{- if $document.kind }}{{ $documents = append $documents $document }}{{ end -}}',
      '{{- end -}}',
      '{{ dict "documents" $documents | mustToJson }}',
    ].join('\n'));
    writeFileSync(join(decoder, 'input.yaml'), text);
    const output = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `text=${join(decoder, 'input.yaml')}`],
      { encoding: 'utf8', maxBuffer: 256 * MIB });
    return JSON.parse(output.replace(/^---\r?\n# Source: [^\n]*\n/, '')).documents;
  } finally {
    rmSync(decoder, { recursive: true, force: true });
  }
}

const chartCache = () => process.env.OSAAN_CHART_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'osaan-charts');

const run = (cmd, args, options = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 512 * MIB, stdio: ['ignore', 'pipe', 'pipe'], ...options });

// A downloaded copy of a remote chart, fetched once per chart and version.
export function chartDirectory({ repoURL, chart, targetRevision }, cache = chartCache()) {
  if (!/^https?:\/\//.test(repoURL)) throw new Error(`${chart}: only HTTP Helm repositories are supported, not ${repoURL}`);
  const slot = join(cache, `${chart}-${targetRevision}`);
  if (!existsSync(join(slot, chart, 'Chart.yaml'))) {
    mkdirSync(cache, { recursive: true });
    const staging = mkdtempSync(join(cache, '.pull-'));
    try {
      run('helm', ['pull', chart, '--repo', repoURL, '--version', targetRevision, '--untar', '--untardir', staging]);
      rmSync(slot, { recursive: true, force: true });
      renameSync(staging, slot);
    } catch (error) {
      rmSync(staging, { recursive: true, force: true });
      throw new Error(`could not download ${chart} ${targetRevision} from ${repoURL}: ${error.stderr ?? error.message}`);
    }
  }
  return join(slot, chart);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

// Renders what one Application's source deploys, as ArgoCD would.
export function renderSource(source, { namespace, name, root = ROOT, kube, cache } = {}) {
  const helmArgs = (releaseDir) => {
    const helm = source.helm ?? {};
    const args = ['template', helm.releaseName ?? name, releaseDir, '--namespace', namespace, ...(kube ? ['--kube-version', kube] : [])];
    const scratch = mkdtempSync(join(tmpdir(), 'memory-budget-values-'));
    for (const file of helm.valueFiles ?? []) args.push('-f', file.startsWith('/') ? join(root, file) : join(releaseDir, file));
    if (helm.values) {
      writeFileSync(join(scratch, 'values.yaml'), helm.values);
      args.push('-f', join(scratch, 'values.yaml'));
    }
    if (helm.valuesObject) {
      writeFileSync(join(scratch, 'values-object.yaml'), JSON.stringify(helm.valuesObject));
      args.push('-f', join(scratch, 'values-object.yaml'));
    }
    for (const { name: key, value, forceString } of helm.parameters ?? []) args.push(forceString ? '--set-string' : '--set', `${key}=${value}`);
    return { args, scratch };
  };
  const helmTemplate = (releaseDir) => {
    const { args, scratch } = helmArgs(releaseDir);
    try {
      return parseDocuments(run('helm', args));
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  };

  if (source.chart) return helmTemplate(chartDirectory(source, cache));

  const thisRepository = /github\.com\/MiguelSombrero\/osaan(\.git)?$/.test(source.repoURL);
  if (!thisRepository) throw new Error(`${name}: ${source.repoURL} is not this repository; list the Application in NO_PODS if it has no pods`);
  const dir = join(root, source.path);
  if (existsSync(join(dir, 'Chart.yaml'))) return helmTemplate(dir);
  if (existsSync(join(dir, 'kustomization.yaml'))) return kustomize(dir, cache);
  const exclude = source.directory?.exclude;
  return walk(dir)
    .filter((file) => /\.(ya?ml)$/.test(file) && (source.directory?.recurse || dirname(file) === dir) && relative(dir, file) !== exclude)
    .flatMap((file) => parseDocuments(readFileSync(file, 'utf8')));
}

// `kubectl kustomize` of a directory. When it names remote files its output is
// cached, keyed by everything in the directory (the remote files are pinned by
// version in their URLs).
function kustomize(dir, cache = chartCache()) {
  const files = walk(dir).sort();
  const text = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  if (!/^\s*-?\s*https?:\/\//m.test(text)) return parseDocuments(run('kubectl', ['kustomize', dir]));
  const key = createHash('sha256').update(files.map((file) => `${relative(dir, file)}\n${readFileSync(file, 'utf8')}`).join('\n')).digest('hex').slice(0, 16);
  const cached = join(cache, `kustomize-${key}.yaml`);
  if (!existsSync(cached)) {
    mkdirSync(cache, { recursive: true });
    writeFileSync(cached, run('kubectl', ['kustomize', dir]));
  }
  return parseDocuments(readFileSync(cached, 'utf8'));
}

// --- Applications ---------------------------------------------------------

// `{{.key}}` from a list element; `{{ index .images .key }}` is the commit tag
// the git generator reads from images.yaml, which does not change a request.
export function expandTemplate(value, params) {
  if (typeof value === 'string') {
    return value
      .replace(/\{\{\s*index\s+\.\w+\s+\.\w+\s*\}\}/g, 'placeholder')
      .replace(/\{\{\s*\.(\w+)\s*\}\}/g, (_, key) => {
        if (!(key in params)) throw new Error(`ApplicationSet template uses {{.${key}}}, which no generator gives`);
        return params[key];
      })
      .replace(/\{\{[^}]*\}\}/, (expr) => { throw new Error(`ApplicationSet template uses ${expr}, which the memory budget does not expand`); });
  }
  if (Array.isArray(value)) return value.map((v) => expandTemplate(v, params));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expandTemplate(v, params)]));
  return value;
}

// The parameter sets of an ApplicationSet's generators: list elements, the
// entries of a git files generator's JSON file (the app registry) and a matrix
// of them, filtered by the generator's selector. The image tags are on their own
// branch, not in the working tree, and change no request: they add nothing.
function generate(generator) {
  const { selector, ...kinds } = generator;
  const params = parameters(kinds);
  if (!selector) return params;
  if (!selector.matchLabels || selector.matchExpressions) throw new Error('an ApplicationSet selector is supported with matchLabels only');
  return params.filter((p) => Object.entries(selector.matchLabels).every(([key, value]) => p[key] === value));
}

function parameters(generator) {
  if (generator.list) return generator.list.elements;
  if (generator.git) {
    if (generator.git.revision === IMAGES_BRANCH) return [{}];
    return generator.git.files.flatMap(({ path }) => JSON.parse(readFileSync(join(ROOT, path), 'utf8')));
  }
  if (generator.matrix) {
    return generator.matrix.generators.map(generate).reduce((all, next) => all.flatMap((a) => next.map((b) => ({ ...a, ...b }))), [{}]);
  }
  throw new Error(`ApplicationSet generator ${Object.keys(generator).join(', ')} is not supported by the memory budget`);
}

// Every Application the argocd/apps directory declares, with ApplicationSets expanded.
export function applicationsIn(documents) {
  const apps = [];
  for (const doc of documents) {
    if (doc.kind === 'Application') apps.push(doc);
    if (doc.kind === 'ApplicationSet') {
      const params = doc.spec.generators.flatMap(generate);
      for (const p of params) apps.push(expandTemplate(doc.spec.template, p));
    }
  }
  return apps;
}

export function main() {
  const setup = readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8');
  const allocatable = nodeAllocatableBytes(setup);
  const dir = join(ROOT, 'argocd/apps');
  const documents = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => parseDocuments(readFileSync(join(dir, f), 'utf8')));
  const rendered = {};
  const known = new Set();
  for (const app of applicationsIn(documents)) {
    const name = app.metadata.name;
    known.add(name);
    if (name in NO_PODS) continue;
    rendered[name] = renderSource(app.spec.source, { namespace: app.spec.destination.namespace, name, kube: kubeVersion(setup) });
  }
  const stale = Object.keys(NO_PODS).filter((name) => !known.has(name));
  if (stale.length > 0) throw new Error(`NO_PODS lists ${stale.join(', ')}, which no Application declares`);
  // A Gateway's proxy is sized by istiod, which another Application installs.
  const gateways = gatewayResources(Object.values(rendered).flat());
  const apps = Object.fromEntries(Object.entries(rendered).map(([name, docs]) => [name, podsOf(docs, { gateways })]));
  const result = evaluate(apps, allocatable);
  console.log(report(result, allocatable));
  for (const problem of result.problems) console.error(`✗ ${problem}`);
  return result.problems.length === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exitCode = 1;
  }
}
