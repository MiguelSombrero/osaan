// Every platform component is one ArgoCD Application at a pinned version, and
// a fresh cluster converges without a manual step: the Applications wait for
// what they depend on, and the pieces of one setting agree with one another.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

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
      seen('chart', `${source.repoURL}/${source.chart}`, app, charts);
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
  assert.deepEqual(duplicateProblems([a, application('b', 'istiod', 'other')]), ['chart https://charts.example.org/istiod is declared by a and b']);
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
  ['istiod', 'istio-cni', 'ztunnel', 'cloudnative-pg', 'keycloak-operator', 'rabbitmq-operator', 'secrets'],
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

test('ArgoCD manages itself with KSOPS and the age key, and leaves argocd-secret to the secrets application', () => {
  const values = helmValues('argocd');
  const version = readFileSync(join(ROOT, 'argocd/apps/argocd-app.yaml'), 'utf8').match(/viaductoss\/ksops:(v\d+\.\d+\.\d+)\s+# https:\/\/github\.com\/viaduct-ai\/kustomize-sops\/releases/)?.[1];
  assert.ok(version, 'the KSOPS image is pinned, with its releases page');

  assert.equal(values.configs.cm['kustomize.buildOptions'], '--enable-alpha-plugins --enable-exec');
  assert.equal(values.configs.params['server.insecure'], true);
  assert.equal(values.configs.secret.createSecret, false, 'environments/osaan-dev/secrets holds argocd-secret');

  const [init] = values.repoServer.initContainers;
  assert.equal(init.image, `viaductoss/ksops:${version}`);
  assert.deepEqual(init.command.slice(0, 3), ['/usr/local/bin/ksops', 'install', '--with-kustomize']);
  const tools = init.volumeMounts.find((m) => m.mountPath === init.command[3]);
  assert.ok(tools, 'the init container installs into a mounted volume');

  const { volumeMounts, volumes, env } = values.repoServer;
  for (const [path, subPath] of [['/usr/local/bin/ksops', 'ksops'], ['/usr/local/bin/kustomize', 'kustomize']]) {
    assert.ok(volumeMounts.some((m) => m.mountPath === path && m.subPath === subPath && m.name === tools.name), path);
  }
  const key = volumeMounts.find((m) => m.name === 'sops-age');
  assert.equal(key.readOnly, true);
  assert.equal(volumes.find((v) => v.name === 'sops-age').secret.secretName, 'sops-age');
  assert.deepEqual(env, [{ name: 'SOPS_AGE_KEY_FILE', value: `${key.mountPath}/keys.txt` }]);
});

test('the Java truststore is issued by cert-manager from the cluster CA, with no keytool', () => {
  const [certificate] = readYamlDocuments(join(ROOT, ENVIRONMENT, 'platform/certificate/osaan-truststore.yaml'));
  assert.equal(certificate.kind, 'Certificate');
  assert.equal(certificate.metadata.namespace, 'osaan-dev');
  assert.deepEqual(certificate.spec.issuerRef, { name: 'ca-issuer', kind: 'ClusterIssuer' });
  assert.equal(certificate.spec.keystores.jks.create, true);
  const chart = readYaml(join(ROOT, 'charts/osaan-microservice/values.yaml'));
  assert.equal(chart.keycloak.truststore.secretName, certificate.spec.secretName);
  assert.equal(chart.keycloak.truststore.subPath, 'truststore.jks', 'the key cert-manager writes the CA into');
  const secrets = readFileSync(join(ROOT, ENVIRONMENT, 'secrets/ksops-generator.yaml'), 'utf8');
  assert.match(secrets, /truststore\.enc\.yaml/, 'the keystore password is a SOPS secret');
});
