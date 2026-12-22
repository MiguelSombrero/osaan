import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYaml, readYamlDocuments } from './lib/yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const APPS_DIR = join(ROOT, 'argocd/apps');
const ENVIRONMENT = 'environments/osaan-dev';

const appFiles = () => readdirSync(APPS_DIR).filter((f) => /\.ya?ml$/.test(f));
const applications = () => appFiles().flatMap((f) => readYamlDocuments(join(APPS_DIR, f))).filter((d) => d.kind === 'Application');

// Two Applications that install the same chart or the same release fight over it.
export function duplicateProblems(apps) {
  const problems = [];
  const seen = (label, key, app, map) => {
    if (map.has(key)) problems.push(`${label} ${key} is declared by ${map.get(key)} and ${app.metadata.name}`);
    else map.set(key, app.metadata.name);
  };
  const charts = new Map();
  const releases = new Map();
  const paths = new Map();
  for (const app of apps) {
    const { source, destination } = app.spec;
    if (source.chart) {
      // Staging runs the same charts in its own namespace.
      seen('chart', `${source.repoURL}/${source.chart} in ${destination.namespace}`, app, charts);
      seen('release', `${source.helm?.releaseName ?? app.metadata.name} in ${destination.namespace}`, app, releases);
    } else if (source.path) {
      seen('path', `${source.repoURL}/${source.path}`, app, paths);
    }
  }
  return problems;
}

const application = (name, chart, namespace, releaseName) => ({
  metadata: { name },
  spec: { source: { repoURL: 'https://charts.example.org', chart, helm: releaseName ? { releaseName } : undefined }, destination: { namespace } },
});

test('two Applications that declare the same chart or release are a problem', () => {
  const a = application('a', 'istiod', 'istio-system');
  assert.deepEqual(duplicateProblems([a, application('b', 'gateway', 'istio-system')]), []);
  assert.deepEqual(duplicateProblems([a, application('b', 'istiod', 'istio-system', 'b')]), ['chart https://charts.example.org/istiod in istio-system is declared by a and b']);
  assert.deepEqual(duplicateProblems([a, application('b', 'istiod', 'other')]), []);
  assert.deepEqual(duplicateProblems([a, application('a2', 'gateway', 'istio-system', 'a')]), ['release a in istio-system is declared by a and a2']);
  const git = (name, path) => ({ metadata: { name }, spec: { source: { repoURL: 'r', path }, destination: { namespace: 'n' } } });
  assert.equal(duplicateProblems([git('a', 'x'), git('b', 'x')]).length, 1);
});

test('no two Applications declare the same chart, release or directory', () => {
  assert.deepEqual(duplicateProblems(applications()), []);
});

const byName = Object.fromEntries(applications().map((app) => [app.metadata.name, app]));
const wave = (name) => Number(byName[name].metadata.annotations['argocd.argoproj.io/sync-wave']);

const helmValues = (name) => parseYaml(byName[name].spec.source.helm.values);

const kustomization = (dir) => readYaml(join(ROOT, ENVIRONMENT, 'operators', dir, 'kustomization.yaml'));

test('every chart is pinned to one version', () => {
  const charts = Object.values(byName).filter((app) => app.spec.source.chart);
  assert.ok(charts.length > 0);
  for (const app of charts) assert.match(app.spec.source.targetRevision, /^v?\d+\.\d+\.\d+$/, app.metadata.name);
});

test('the Keycloak operator and its CRDs come from one release tag', () => {
  const { resources } = kustomization('keycloak');
  const tags = resources.map((url) => url.match(/^https:\/\/raw\.githubusercontent\.com\/keycloak\/keycloak-k8s-resources\/(\d+\.\d+\.\d+)\/kubernetes\/[\w.-]+\.ya?ml$/)?.[1]);
  assert.ok(tags.every(Boolean) && new Set(tags).size === 1, `one Keycloak release tag: ${resources}`);
});

// Each layer waits for the one before it: the CRDs and webhooks, then the control
// plane and the operators that need them, then everything that declares a custom
// resource or runs in the mesh, then the workflows that need Testkube's CRDs.
const LAYERS = [
  ['argocd', 'cert-manager', 'istio-base', 'gateway-api-crds', 'coredns-override'],
  ['istiod', 'istio-cni', 'ztunnel', 'trust-manager', 'cloudnative-pg', 'keycloak-operator', 'rabbitmq-operator', 'secrets'],
  ['argocd-platform', 'argocd-gateways', 'testkube', 'valkey'],
  ['argocd-testkube'],
];

test('the Applications order a fresh cluster with sync waves: CRDs, then what uses them', () => {
  // The root application's waves only hold when a child counts as healthy, not just created.
  const health = helmValues('argocd').configs.cm['resource.customizations.health.argoproj.io_Application'];
  assert.match(health, /obj\.status\.health\.status/);
  for (const [earlier, later] of LAYERS.slice(0, -1).map((layer, i) => [layer, LAYERS[i + 1]])) {
    for (const a of earlier) for (const b of later) assert.ok(wave(a) < wave(b), `${b} waits for ${a}`);
  }
});

test('the KSOPS binaries and the age key reach the repository server where it looks for them', () => {
  const { initContainers: [init], volumeMounts, volumes, env } = helmValues('argocd').repoServer;
  const installed = init.volumeMounts.find((m) => m.mountPath === init.command.at(-1));
  assert.ok(installed, 'the init container installs into a mounted volume');
  for (const tool of ['ksops', 'kustomize']) {
    assert.ok(volumeMounts.some((m) => m.name === installed.name && m.subPath === tool && m.mountPath === `/usr/local/bin/${tool}`), tool);
  }
  const key = volumeMounts.find((m) => m.mountPath === dirname(env.find((e) => e.name === 'SOPS_AGE_KEY_FILE').value));
  assert.ok(volumes.some((v) => v.name === key?.name && v.secret), 'SOPS_AGE_KEY_FILE is in a mounted secret');
});
