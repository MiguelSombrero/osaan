// The mesh runs in ambient mode (iteration 4 task 05): istio-cni and ztunnel
// carry the pods of osaan-dev, a waypoint keeps their L7 telemetry, tracing and
// DestinationRules, no pod has a sidecar, and the workload certificates live
// longer than the day they used to.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SERVICES, appValues, chartDir } from './render-chart.mjs';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENVIRONMENT = 'environments/osaan-dev';

const applications = readdirSync(join(ROOT, 'argocd/apps'))
  .filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) => readYamlDocuments(join(ROOT, 'argocd/apps', f)))
  .filter((d) => d.kind === 'Application');
const app = (name) => {
  const found = applications.find((a) => a.metadata.name === name);
  assert.ok(found, `${name} is an Application`);
  return found;
};
const values = (name) => parseYaml(app(name).spec.source.helm.values);
const wave = (name) => Number(app(name).metadata.annotations['argocd.argoproj.io/sync-wave']);
const namespaces = readYamlDocuments(join(ROOT, ENVIRONMENT, 'bootstrap/namespaces.yaml'));

// "168h" or "7d" as hours.
const hours = (duration) => {
  const [, amount, unit] = /^(\d+)(h|d)$/.exec(duration) ?? [];
  assert.ok(amount, `${duration} is a duration in hours or days`);
  return Number(amount) * (unit === 'd' ? 24 : 1);
};

test('Istio\'s control plane has the ambient profile, and the CNI node agent and ztunnel are installed beside it', () => {
  assert.equal(values('istiod').profile, 'ambient');
  const cni = app('istio-cni');
  assert.equal(cni.spec.source.chart, 'cni');
  assert.equal(values('istio-cni').profile, 'ambient');
  // k3d runs k3s, which keeps its CNI configuration and binaries in its own folders;
  // the chart's k3d platform names /bin, where k3s no longer looks (and the node's
  // sandboxes then fail with `failed to find plugin "istio-cni"`).
  assert.equal(values('istio-cni').global.platform, 'k3s');
  assert.equal(app('ztunnel').spec.source.chart, 'ztunnel');
});

test('the CNI node agent and ztunnel are running before anything in osaan-dev starts', () => {
  for (const name of ['istio-cni', 'ztunnel']) {
    assert.equal(app(name).spec.project, 'platform', name);
    assert.ok(wave(name) <= wave('istiod'), `${name} syncs with Istiod, before the wave that creates the pods`);
  }
  assert.ok(wave('argocd-platform') > wave('ztunnel'));
});

test('osaan-dev is an ambient namespace and has no sidecar injection', () => {
  const labels = namespaces.find((n) => n.metadata.name === 'osaan-dev').metadata.labels;
  assert.equal(labels['istio.io/dataplane-mode'], 'ambient');
  assert.equal(labels['istio-injection'], undefined);
});

test('no file in the repository asks for a sidecar', () => {
  const problems = [];
  for (const dir of ['environments', 'charts', 'argocd']) {
    for (const entry of readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.ya?ml$/.test(entry.name)) continue;
      const file = join(entry.parentPath, entry.name);
      const text = readFileSync(file, 'utf8');
      if (/istio-injection|sidecar\.istio\.io\/inject|^kind: Sidecar$/m.test(text)) problems.push(file);
    }
  }
  assert.deepEqual(problems, []);
});

test('osaan-dev has a waypoint', () => {
  const [waypoint] = readYamlDocuments(join(ROOT, ENVIRONMENT, 'platform/istio/waypoint.yaml'));
  assert.equal(waypoint.kind, 'Gateway');
  assert.equal(waypoint.metadata.name, 'waypoint');
  assert.equal(waypoint.metadata.namespace, 'osaan-dev');
  assert.equal(waypoint.spec.gatewayClassName, 'istio-waypoint');
  assert.deepEqual(waypoint.spec.listeners.map((l) => [l.port, l.protocol]), [[15008, 'HBONE']]);
});

// The services the waypoint serves: every Osaan app's, the infrastructure's (databases, broker) are left on ztunnel.
const APPS = [...SERVICES.map((name) => [name, 'osaan-microservice']), ...['osaan-ui', 'osaan-admin-ui', 'osaan-admin-backend'].map((name) => [name, 'osaan-ui'])];

function renderedService(name, chart) {
  const manifest = execFileSync(
    'helm',
    ['template', name, chartDir(chart), '-f', appValues(name), '--set-string', 'image.tag=test', '--show-only', 'templates/service.yaml'],
    { encoding: 'utf8' },
  );
  return parseYaml(manifest.replace(/^---\n# Source: [^\n]*\n/, ''));
}

test('every Osaan service goes through the waypoint, from the mesh and from the ingress gateway', () => {
  for (const [name, chart] of APPS) {
    const { metadata } = renderedService(name, chart);
    assert.equal(metadata.labels?.['istio.io/use-waypoint'], 'waypoint', name);
    assert.equal(metadata.labels?.['istio.io/ingress-use-waypoint'], 'true', name);
  }
});

test('a chart used without a waypoint leaves its Service unlabelled', () => {
  const manifest = execFileSync(
    'helm',
    ['template', 'x', chartDir('osaan-microservice'), '--set-string', 'image.tag=test', '--set', 'svcName=x', '--set', 'name=x', '--show-only', 'templates/service.yaml'],
    { encoding: 'utf8' },
  );
  assert.doesNotMatch(manifest, /use-waypoint/);
});

test('workload certificates outlive a day, and Istiod issues them that long', () => {
  const ztunnel = hours(values('ztunnel').env.SECRET_TTL);
  const istiod = values('istiod').pilot.env;
  assert.ok(ztunnel > 24, 'ztunnel asks for more than a day');
  assert.equal(hours(istiod.DEFAULT_WORKLOAD_CERT_TTL), ztunnel, 'Istiod issues that long to a proxy that asks for no lifetime');
  // The waypoint and the ingress gateway are Envoy proxies, which ask for their lifetime through pilot-agent's SECRET_TTL.
  const proxies = values('istiod').meshConfig.defaultConfig.proxyMetadata.SECRET_TTL;
  assert.equal(hours(proxies), ztunnel, 'the waypoint and the ingress gateway ask for it too');
  // Istiod's own maximum is 90 days unless raised or lowered; it must not cap the request.
  if (istiod.MAX_WORKLOAD_CERT_TTL) assert.ok(hours(istiod.MAX_WORKLOAD_CERT_TTL) >= ztunnel);
});

test('ztunnel and the CNI node agent declare small memory requests, not the charts\' defaults', () => {
  assert.equal(values('ztunnel').resources.requests.memory, '64Mi');
  assert.equal(values('istio-cni').resources.requests.memory, '64Mi');
});
