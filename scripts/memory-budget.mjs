#!/usr/bin/env node
// Jobs and Testkube runs are not counted: they come and go in the share left over.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEPLOYED_APP_NAMES } from './apps.mjs';
import { isMainScript } from './lib/main-script.mjs';
import { IMAGES_BRANCH } from './record-image-tags.mjs';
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

// Helm parses the YAML: scripts install no packages.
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

export function chartDirectory({ repoURL, chart, targetRevision }, cache = chartCache()) {
  if (!/^https?:\/\//.test(repoURL)) throw new Error(`${chart}: only HTTP Helm repositories are supported, not ${repoURL}`);
  const slot = join(cache, `${chart}-${targetRevision}`);
  const chartYaml = join(slot, chart, 'Chart.yaml');
  if (!existsSync(chartYaml)) {
    mkdirSync(cache, { recursive: true });
    const staging = mkdtempSync(join(cache, '.pull-'));
    try {
      run('helm', ['pull', chart, '--repo', repoURL, '--version', targetRevision, '--untar', '--untardir', staging]);
      renameSync(staging, slot);
    } catch (error) {
      // Test files run at once: another can have put the chart here meanwhile, and be rendering it.
      if (!existsSync(chartYaml)) throw new Error(`could not download ${chart} ${targetRevision} from ${repoURL}: ${error.stderr ?? error.message}`);
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  return join(slot, chart);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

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

// Remote resources are pinned by version, so the directory's content is the cache key.
function kustomize(dir, cache = chartCache()) {
  if (/^\s*-\s*ksops-generator\.yaml\s*$/m.test(readFileSync(join(dir, 'kustomization.yaml'), 'utf8'))) return kustomizeWithoutKsops(dir, cache);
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

// kubectl cannot run KSOPS, and the Secrets it makes hold no pods.
function kustomizeWithoutKsops(dir, cache) {
  const scratch = mkdtempSync(join(tmpdir(), 'memory-budget-ksops-'));
  try {
    cpSync(dir, scratch, { recursive: true });
    const file = join(scratch, 'kustomization.yaml');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/^generators:\n(?:\s+-.*\n?)+/m, ''));
    return kustomize(scratch, cache);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

// Staging has no release.yaml until the first promotion, and dev can have an app
// no release has yet. Those count as if they ran, so the budget never forgets
// them; a release changes no request.
export function plannedRelease(root = ROOT) {
  const placeholders = Object.fromEntries(DEPLOYED_APP_NAMES.map((name) => [name, `sha256:${'0'.repeat(64)}`]));
  const file = join(root, RELEASE_FILE);
  if (!existsSync(file)) return { version: 'v0.0.0', digests: placeholders };
  const { version, digests } = parseRelease(readFileSync(file, 'utf8'));
  return { version, digests: { ...placeholders, ...digests } };
}

// An image tag changes no request, so what no generator gives renders as a placeholder.
export function expandTemplate(value, params) {
  if (typeof value === 'string') {
    return value
      .replace(/\{\{\s*if index\s+\.(\w+)\s+\.(\w+)\s*\}\}(.*?)\{\{\s*else\s*\}\}(.*?)\{\{\s*end\s*\}\}/g,
        (_, map, key, yes, no) => (params[map]?.[params[key]] ? yes : no))
      .replace(/\{\{\s*index\s+\.(\w+)\s+\.(\w+)\s*\}\}/g, (_, map, key) => params[map]?.[params[key]] ?? 'placeholder')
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

// The chart of a release's tag renders from the working tree, so its files are read there too.
function readWorkingTree(revision, path) {
  if (revision === IMAGES_BRANCH) {
    // Budget all enabled workloads, even while their first image is being published.
    return { images: Object.fromEntries(DEPLOYED_APP_NAMES.map((app) => [app, 'placeholder'])) };
  }
  return path === RELEASE_FILE ? plannedRelease() : JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
}

function generate(generator, read) {
  const { selector, ...kinds } = generator;
  const params = parameters(kinds, read);
  if (!selector) return params;
  const labels = Object.entries(selector.matchLabels ?? {});
  const expressions = selector.matchExpressions ?? [];
  if (expressions.some(({ operator }) => operator !== 'DoesNotExist')) {
    throw new Error('the memory budget supports only DoesNotExist ApplicationSet matchExpressions');
  }
  return params.filter((p) => labels.every(([key, value]) => p[key] === value)
    && expressions.every(({ key }) => !Object.hasOwn(p, key)));
}

function parameters(generator, read) {
  if (generator.list) {
    const { elements = [], elementsYaml } = generator.list;
    return elementsYaml ? [...elements, ...JSON.parse(elementsYaml)] : elements;
  }
  if (generator.git) {
    const { revision, files } = generator.git;
    return files.flatMap(({ path }) => [read(revision, path)].flat());
  }
  if (generator.matrix) {
    // As Argo CD does: the second generator is rendered with each of the first's parameters.
    const [first, second] = generator.matrix.generators;
    return generate(first, read).flatMap((a) => generate(expandTemplate(second, a), read).map((b) => ({ ...a, ...b })));
  }
  throw new Error(`ApplicationSet generator ${Object.keys(generator).join(', ')} is not supported by the memory budget`);
}

export function applicationsIn(documents, { read = readWorkingTree } = {}) {
  const apps = [];
  for (const doc of documents) {
    if (doc.kind === 'Application') apps.push(doc);
    if (doc.kind === 'ApplicationSet') {
      const params = doc.spec.generators.flatMap((generator) => generate(generator, read));
      for (const p of params) apps.push(expandTemplate(doc.spec.template, p));
    }
  }
  return apps;
}

function publishedStaging(documents, release, kube) {
  const root = mkdtempSync(join(tmpdir(), 'memory-budget-release-'));
  try {
    const files = ['apps.json', 'charts/osaan-app', 'environments/osaan-dev/app-defaults',
      'environments/osaan-dev/values', 'environments/osaan-staging/values'];
    // A CI checkout has no tags; offline, a tag already here is used.
    try {
      run('git', ['fetch', '--quiet', '--no-tags', 'origin', `refs/tags/${release.version}:refs/tags/${release.version}`], { cwd: ROOT });
    } catch {}
    const archive = run('git', ['archive', `refs/tags/${release.version}`, ...files], { cwd: ROOT, encoding: null });
    run('tar', ['-xf', '-', '-C', root], { input: archive, stdio: ['pipe', 'ignore', 'pipe'] });
    const read = (_, path) => path === RELEASE_FILE ? release : JSON.parse(readFileSync(join(root, path), 'utf8'));
    return Object.fromEntries(applicationsIn(documents, { read }).map(({ metadata, spec }) => [
      metadata.name, renderSource(spec.source, { root, namespace: spec.destination.namespace, name: metadata.name, kube }),
    ]));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export function main() {
  const setup = readFileSync(join(ROOT, 'setup-cluster.sh'), 'utf8');
  const allocatable = nodeAllocatableBytes(setup);
  const dir = join(ROOT, 'argocd/apps');
  const documents = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => parseDocuments(readFileSync(join(dir, f), 'utf8')));
  const kube = kubeVersion(setup);
  const stagingSets = documents.filter((doc) => doc.kind === 'ApplicationSet' && doc.metadata.name === 'osaan-staging-apps');
  const staged = applicationsIn(stagingSets);
  const stagedNames = new Set(staged.map(({ metadata }) => metadata.name));
  const rendered = {};
  const known = new Set();
  for (const app of [...applicationsIn(documents.filter((doc) => !stagingSets.includes(doc))), ...staged]) {
    const name = app.metadata.name;
    known.add(name);
    if (name in NO_PODS) continue;
    rendered[name] = renderSource(app.spec.source, { namespace: app.spec.destination.namespace, name, kube });
  }
  const stale = Object.keys(NO_PODS).filter((name) => !known.has(name));
  if (stale.length > 0) throw new Error(`NO_PODS lists ${stale.join(', ')}, which no Application declares`);
  // A Gateway's proxy is sized by istiod, which another Application installs.
  const gateways = gatewayResources(Object.values(rendered).flat());
  const apps = Object.fromEntries(Object.entries(rendered).map(([name, docs]) => [name, podsOf(docs, { gateways })]));
  const releaseFile = join(ROOT, RELEASE_FILE);
  const budgets = [];
  if (existsSync(releaseFile)) {
    const release = parseRelease(readFileSync(releaseFile, 'utf8'));
    const staging = publishedStaging(stagingSets, release, kube);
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
    process.exitCode = main();
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exitCode = 1;
  }
}
