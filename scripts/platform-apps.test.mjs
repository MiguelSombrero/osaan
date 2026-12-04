// Every platform component has exactly one ArgoCD Application (iteration 4 task
// 03), in the platform project, at a pinned version, with the memory requests
// that setup-cluster.sh used to patch on declared in the Application and
// ordered with sync waves so that a fresh cluster converges without a manual step.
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

// What setup-cluster.sh installed with Helm or kubectl before ArgoCD owned it.
const COMPONENTS = {
  argocd: { chart: 'argo-cd', repo: 'https://argoproj.github.io/argo-helm', namespace: 'argocd' },
  'cert-manager': { chart: 'cert-manager', repo: 'https://charts.jetstack.io', namespace: 'cert-manager' },
  'istio-base': { chart: 'base', repo: 'https://istio-release.storage.googleapis.com/charts', namespace: 'istio-system' },
  istiod: { chart: 'istiod', repo: 'https://istio-release.storage.googleapis.com/charts', namespace: 'istio-system' },
  'istio-ingressgateway': { chart: 'gateway', repo: 'https://istio-release.storage.googleapis.com/charts', namespace: 'istio-system' },
  'cloudnative-pg': { chart: 'cloudnative-pg', repo: 'https://cloudnative-pg.github.io/charts', namespace: 'cnpg-system' },
  testkube: { chart: 'testkube', repo: 'https://kubeshop.github.io/helm-charts', namespace: 'testkube' },
  'keycloak-operator': { path: `${ENVIRONMENT}/operators/keycloak`, namespace: 'keycloak' },
  'rabbitmq-operator': { path: `${ENVIRONMENT}/operators/rabbitmq`, namespace: 'rabbitmq-system' },
  'coredns-override': { path: `${ENVIRONMENT}/coredns`, namespace: 'kube-system' },
};
const REPOSITORY = 'https://github.com/MiguelSombrero/osaan.git';
const byName = Object.fromEntries(applications().map((app) => [app.metadata.name, app]));
const wave = (name) => Number(byName[name].metadata.annotations['argocd.argoproj.io/sync-wave']);

test('each platform component is one Application in the platform project, from its chart or directory', () => {
  for (const [name, expected] of Object.entries(COMPONENTS)) {
    const app = byName[name];
    assert.ok(app, `${name} has an Application`);
    assert.equal(app.spec.project, 'platform', name);
    assert.equal(app.spec.destination.namespace, expected.namespace, name);
    if (expected.chart) {
      assert.equal(app.spec.source.chart, expected.chart, name);
      assert.equal(app.spec.source.repoURL, expected.repo, name);
      assert.match(app.spec.source.targetRevision, /^v?\d+\.\d+\.\d+$/, `${name} is pinned to one chart version`);
    } else {
      assert.equal(app.spec.source.repoURL, REPOSITORY, name);
      assert.equal(app.spec.source.path, expected.path, name);
    }
    assert.deepEqual(app.spec.syncPolicy.automated, { prune: true, selfHeal: true }, name);
  }
});

const helmValues = (name) => parseYaml(byName[name].spec.source.helm.values);
const get = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);

// The requests that `kubectl set resources` and `--set resources...` gave the
// pods at setup, now in each Application's values.
const MEMORY_REQUESTS = {
  argocd: {
    'controller.resources.requests.memory': '832Mi',
    'repoServer.resources.requests.memory': '64Mi',
    'server.resources.requests.memory': '48Mi',
    'applicationSet.resources.requests.memory': '48Mi',
    'dex.resources.requests.memory': '48Mi',
    'notifications.resources.requests.memory': '48Mi',
    'redis.resources.requests.memory': '16Mi',
  },
  'cert-manager': {
    'resources.requests.memory': '40Mi',
    'cainjector.resources.requests.memory': '96Mi',
    'webhook.resources.requests.memory': '32Mi',
  },
  'cloudnative-pg': { 'resources.requests.memory': '64Mi' },
  testkube: {
    'testkube-api.resources.requests.memory': '112Mi',
    'testkube-api.minio.resources.requests.memory': '112Mi',
    'mongodb.resources.requests.memory': '176Mi',
    'nats.container.merge.resources.requests.memory': '16Mi',
    'nats.reloader.merge.resources.requests.memory': '8Mi',
  },
  istiod: { 'resources.requests.memory': '160Mi', 'global.proxy.resources.requests.memory': '64Mi' },
  'istio-ingressgateway': { 'resources.requests.memory': '80Mi' },
};

test('the memory requests are declared in each Application\'s values', () => {
  for (const [name, requests] of Object.entries(MEMORY_REQUESTS)) {
    const values = helmValues(name);
    for (const [path, memory] of Object.entries(requests)) assert.equal(get(values, path), memory, `${name}: ${path}`);
  }
});

const kustomization = (dir) => readYaml(join(ROOT, ENVIRONMENT, 'operators', dir, 'kustomization.yaml'));
const patchedMemory = (dir, deployment, container) => {
  const patches = kustomization(dir).patches.filter((p) => p.target?.name === deployment).map((p) => parseYaml(p.patch));
  return patches.flatMap((p) => p.spec.template.spec.containers).find((c) => c.name === container)?.resources?.requests?.memory;
};

test('the Keycloak and RabbitMQ operators come from their release manifests, pinned to the release tag, with a memory request patched on', () => {
  const keycloak = kustomization('keycloak');
  assert.equal(keycloak.namespace, 'keycloak');
  const tags = keycloak.resources.map((url) => url.match(/^https:\/\/raw\.githubusercontent\.com\/keycloak\/keycloak-k8s-resources\/(\d+\.\d+\.\d+)\/kubernetes\/[\w.-]+\.ya?ml$/)?.[1]);
  assert.ok(tags.every(Boolean) && new Set(tags).size === 1, `one Keycloak release tag: ${keycloak.resources}`);
  assert.equal(keycloak.resources.length, 3, 'the two CRDs and the operator');
  assert.equal(patchedMemory('keycloak', 'keycloak-operator', 'keycloak-operator'), '224Mi');

  const rabbitmq = kustomization('rabbitmq');
  assert.equal(rabbitmq.resources.length, 1);
  assert.match(rabbitmq.resources[0], /^https:\/\/github\.com\/rabbitmq\/cluster-operator\/releases\/download\/v\d+\.\d+\.\d+\/cluster-operator\.yml$/);
  assert.equal(patchedMemory('rabbitmq', 'rabbitmq-cluster-operator', 'operator'), '48Mi');
});

test('no remote manifest is the source of two kustomizations', () => {
  const urls = ['keycloak', 'rabbitmq'].flatMap((dir) => kustomization(dir).resources);
  const bases = urls.map((url) => url.replace(/\/\d+\.\d+\.\d+\//, '/<tag>/').replace(/\/v\d+\.\d+\.\d+\//, '/<tag>/'));
  assert.equal(new Set(bases).size, bases.length);
});

const options = (name) => byName[name].spec.syncPolicy.syncOptions ?? [];

test('the Applications order a fresh cluster with sync waves: CRDs, then what uses them', () => {
  // The root application's waves only hold when a child counts as healthy, not just created.
  const health = helmValues('argocd').configs.cm['resource.customizations.health.argoproj.io_Application'];
  assert.match(health, /obj\.status\.health\.status/);

  for (const name of ['argocd', 'cert-manager', 'istio-base', 'coredns-override']) assert.equal(wave(name), -2, name);
  // The control plane, and the operators that need cert-manager's webhook and CRDs.
  for (const name of ['istiod', 'cloudnative-pg', 'keycloak-operator', 'rabbitmq-operator', 'secrets']) {
    assert.equal(wave(name), -1, name);
  }
  // Everything that declares a custom resource, or runs in the mesh, waits for them. The gateway pod
  // is injected by Istiod's webhook: created beside Istiod, it keeps the placeholder image `auto`.
  assert.ok(wave('istio-ingressgateway') > wave('istiod'), 'the gateway waits until Istiod can inject it');
  for (const name of ['istio-ingressgateway', 'argocd-platform', 'argocd-gateways', 'testkube', 'valkey']) assert.equal(wave(name), 0, name);
  assert.ok(wave('argocd-testkube') > wave('testkube'), 'the workflows wait for Testkube and its CRDs');
});

test('Applications with resources of another Application\'s CRDs skip the dry run for the missing ones and retry', () => {
  for (const name of ['argocd-platform', 'argocd-testkube', 'testkube', 'rabbitmq-operator']) {
    assert.ok(options(name).includes('SkipDryRunOnMissingResource=true'), name);
    assert.ok(byName[name].spec.syncPolicy.retry?.limit >= 5, `${name} retries`);
  }
  // The operators and Testkube ship CRDs larger than an annotation can hold.
  for (const name of ['argocd', 'keycloak-operator', 'rabbitmq-operator', 'cloudnative-pg', 'testkube', 'cert-manager']) {
    assert.ok(options(name).includes('ServerSideApply=true'), `${name} applies server-side`);
  }
});

test('the root application retries a failed sync for as long as it takes, since it waits for its children\'s health', () => {
  // On a fresh cluster a child is Degraded for minutes (a database image pulls, Keycloak waits for it).
  // A failed wave ends the sync, and ArgoCD does not start the same revision again on its own.
  const readRoot = readYamlDocuments(join(ROOT, 'argocd/app-of-apps.yaml'))[0];
  assert.ok(readRoot.spec.syncPolicy.retry.limit < 0, 'unlimited retries');
  assert.ok(readRoot.spec.syncPolicy.retry.backoff.maxDuration, 'with a cap on the wait');
});

test('Testkube\'s NATS StatefulSet does not stay OutOfSync over the defaults the API server adds to its volume claim template', () => {
  const ignored = byName.testkube.spec.ignoreDifferences.find((d) => d.kind === 'StatefulSet');
  assert.deepEqual(ignored?.jsonPointers, ['/spec/volumeClaimTemplates']);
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

test('PGO and External Secrets are gone: no Application, no registered OCI repository, no project permission', () => {
  for (const name of ['postgres-operator', 'external-secrets']) assert.equal(byName[name], undefined, name);
  assert.equal(helmValues('argocd').configs.repositories, undefined, 'every chart is in a plain Helm repository');
  const project = readYamlDocuments(join(ROOT, 'argocd/projects/platform.yaml'))[0].spec;
  assert.ok(project.sourceRepos.includes('https://cloudnative-pg.github.io/charts'));
  assert.ok(project.destinations.some((d) => d.namespace === 'cnpg-system'));
  for (const gone of ['crunchydata', 'external-secrets', 'postgres-operator']) {
    assert.ok(![...project.sourceRepos, ...project.destinations.map((d) => d.namespace)].some((x) => x.includes(gone)), gone);
  }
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

test('the namespaces the bootstrap puts inputs in exist before any Application', () => {
  const names = readYamlDocuments(join(ROOT, ENVIRONMENT, 'bootstrap/namespaces.yaml')).map((n) => n.metadata.name);
  assert.deepEqual(names, ['argocd', 'osaan-dev', 'testkube']);
});

test('the bootstrap\'s CoreDNS override and Testkube values moved into ArgoCD\'s hands', () => {
  const [configMap] = readYamlDocuments(join(ROOT, ENVIRONMENT, 'coredns/coredns-custom.yaml'));
  assert.equal(configMap.metadata.name, 'coredns-custom');
  assert.equal(configMap.metadata.namespace, 'kube-system');
  assert.match(configMap.data['gateway-hosts.override'], /rewrite name exact keycloak\.local istio-ingressgateway/);
  assert.deepEqual(readdirSync(join(ROOT, ENVIRONMENT, 'bootstrap')).sort(), ['argocd-secret.yaml', 'namespaces.yaml']);
  // ArgoCD v3.3.8's server and Dex exit when argocd-secret is missing, and the chart is told not
  // to create it (the secrets application fills it), so the bootstrap creates it empty.
  const [secret] = readYamlDocuments(join(ROOT, ENVIRONMENT, 'bootstrap/argocd-secret.yaml'));
  assert.equal(secret.kind, 'Secret');
  assert.equal(secret.metadata.name, 'argocd-secret');
  assert.equal(secret.metadata.namespace, 'argocd');
  assert.equal(secret.data ?? secret.stringData, undefined, 'no values: those are in environments/osaan-dev/secrets');
});
