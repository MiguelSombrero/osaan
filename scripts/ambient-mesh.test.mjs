// The mesh runs in ambient mode (iteration 4 task 05). These are the agreements
// between files whose breaking would show only in the cluster, or after a day:
// every Osaan Service names the waypoint that exists, and the three settings
// that give workload certificates their lifetime agree.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, renderService } from './render-chart.mjs';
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

// "168h" or "7d" as hours.
const hours = (duration) => {
  const [, amount, unit] = /^(\d+)(h|d)$/.exec(duration) ?? [];
  assert.ok(amount, `${duration} is a duration in hours or days`);
  return Number(amount) * (unit === 'd' ? 24 : 1);
};

const [waypoint] = readYamlDocuments(join(ROOT, ENVIRONMENT, 'platform/istio/waypoint.yaml'));

// The services the waypoint serves: every Osaan app's, the infrastructure's (databases, broker) are left on ztunnel.
test('every Osaan service goes through the waypoint that osaan-dev has, from the mesh and from the ingress gateway', () => {
  for (const name of APP_NAMES) {
    const { metadata } = renderService(name);
    assert.equal(metadata.labels?.['istio.io/use-waypoint'], waypoint.metadata.name, name);
    assert.equal(metadata.labels?.['istio.io/ingress-use-waypoint'], 'true', name);
  }
});

test('workload certificates outlive a day, and Istiod issues them that long', () => {
  const ztunnel = hours(values('ztunnel').env.SECRET_TTL);
  const istiod = values('istiod').pilot.env;
  assert.ok(ztunnel > 24, 'ztunnel asks for more than a day');
  assert.equal(hours(istiod.DEFAULT_WORKLOAD_CERT_TTL), ztunnel, 'Istiod issues that long to a proxy that asks for no lifetime');
  // The waypoint and the ingress gateway are Envoy proxies, which ask for their lifetime through pilot-agent's SECRET_TTL.
  const proxies = values('istiod').meshConfig.defaultConfig.proxyMetadata.SECRET_TTL;
  assert.equal(hours(proxies), ztunnel, 'the waypoint and the ingress gateway ask for it too');
});

// In the mesh, traffic reaches a pod on ztunnel's tunnel port, not the port the
// client asked for. The Keycloak operator's own NetworkPolicy opens only the
// latter, so without a second one nothing reaches Keycloak: not the gateway,
// not the apps, not the realm sync.
test('Keycloak is in the mesh, and a NetworkPolicy lets the mesh tunnel reach it', () => {
  const keycloak = readYamlDocuments(join(ROOT, ENVIRONMENT, 'platform/keycloak/keycloak.yaml'))[0];
  const { namespace, name } = keycloak.metadata;
  const operator = app('keycloak-operator');
  assert.equal(operator.spec.destination.namespace, namespace);
  assert.equal(operator.spec.syncPolicy.managedNamespaceMetadata?.labels?.['istio.io/dataplane-mode'], 'ambient');

  const policies = readdirSync(join(ROOT, ENVIRONMENT, 'platform/keycloak'))
    .flatMap((file) => readYamlDocuments(join(ROOT, ENVIRONMENT, 'platform/keycloak', file)))
    .filter((d) => d.kind === 'NetworkPolicy' && d.metadata.namespace === namespace);
  const tunnel = policies.find((p) => p.spec.ingress.some((rule) => rule.ports.some((port) => port.port === 15008)));
  assert.ok(tunnel, 'a NetworkPolicy opens HBONE, port 15008');
  // The labels the operator gives the pods of this Keycloak
  assert.deepEqual(tunnel.spec.podSelector.matchLabels, { app: 'keycloak', 'app.kubernetes.io/instance': name });
});
