// Traces travel one way: the services, both UI backends and the mesh's
// proxies send OTLP to the OpenTelemetry Collector, which forwards to Jaeger.
// These are the agreements between files whose breaking would show only as
// missing traces in the cluster.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, effectiveValues } from './render-chart.mjs';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const application = (file) => readYamlDocuments(join(ROOT, file)).find((d) => d.kind === 'Application');

const collector = application('argocd/apps/otel-collector-app.yaml');
const collectorValues = parseYaml(collector.spec.source.helm.values);
const collectorHost = `${collectorValues.fullnameOverride}.${collector.spec.destination.namespace}`;
// The chart's receiver ports, OTLP's own defaults
const OTLP_GRPC = 4317;
const OTLP_HTTP = 4318;
const TRACES_URL = `http://${collectorHost}:${OTLP_HTTP}/v1/traces`;

test('every trace exporter is pointed at the Collector’s OTLP/HTTP traces URL', () => {
  // What each app is given, its kind's defaults included.
  const configured = APP_NAMES
    .map((app) => [app, effectiveValues(app).configMap.data.TRACING_ENDPOINT])
    .filter(([, endpoint]) => endpoint !== undefined);
  assert.ok(configured.length > 0, 'some app is given a tracing endpoint');
  for (const [file, endpoint] of configured) assert.equal(endpoint, TRACES_URL, file);
});

test('the mesh’s proxies send their spans to the Collector, and the Telemetry resource turns that on', () => {
  const istiod = readYamlDocuments(join(ROOT, 'argocd/apps/istio-app.yaml')).find((d) => d.metadata.name === 'istiod');
  const [provider] = parseYaml(istiod.spec.source.helm.values).meshConfig.extensionProviders;
  assert.deepEqual(provider.opentelemetry, { service: `${collectorHost}.svc.cluster.local`, port: OTLP_GRPC });

  const [telemetry] = readYamlDocuments(join(ROOT, 'environments/osaan-dev/platform/istio/telemetry.yaml'));
  assert.equal(telemetry.metadata.namespace, 'istio-system', 'in the root namespace it covers every proxy');
  assert.deepEqual(telemetry.spec.tracing[0].providers, [{ name: provider.name }]);
});

test('the Collector receives OTLP and hands the traces to the Service Jaeger exposes', () => {
  assert.equal(collectorValues.config.exporters['otlp_grpc/jaeger'].endpoint, `jaeger.istio-system:${OTLP_GRPC}`);
  // The chart names its Service after the release: `jaeger`, the name the gateway route uses too
  const jaeger = readYamlDocuments(join(ROOT, 'argocd/apps/istio-addons-app.yaml')).find((d) => d.metadata.name === 'istio-addon-jaeger');
  assert.equal(jaeger.spec.source.helm.releaseName, 'jaeger');
  assert.equal(jaeger.spec.destination.namespace, 'istio-system');
});

const addons = readYamlDocuments(join(ROOT, 'argocd/apps/istio-addons-app.yaml'));
const lokiApp = application('argocd/apps/loki-app.yaml');
// The chart's Service for the one process, named after the release
const LOKI_URL = `http://${lokiApp.spec.source.helm.releaseName}.${lokiApp.spec.destination.namespace}:3100`;

test('the Collector hands the logs to the Service Loki exposes, and Grafana reads them there', () => {
  assert.equal(collectorValues.config.exporters['otlp_http/loki'].endpoint, `${LOKI_URL}/otlp`);
  assert.deepEqual(collectorValues.config.service.pipelines.logs.exporters, ['otlp_http/loki']);

  const grafana = addons.find((d) => d.metadata.name === 'istio-addon-grafana');
  const { datasources } = parseYaml(grafana.spec.source.helm.values).datasources['datasources.yaml'];
  assert.deepEqual(datasources.filter((d) => d.type === 'loki').map((d) => d.url), [LOKI_URL]);
});

test('Kiali’s links to a trace go to the host the gateway serves Jaeger on', () => {
  // Without it, or with another host, "Show in Tracing" opens nothing
  const kiali = addons.find((d) => d.metadata.name === 'istio-addon-kiali');
  const { external_url: externalUrl } = parseYaml(kiali.spec.source.helm.values).external_services.tracing;
  const [route] = readYamlDocuments(join(ROOT, 'environments/osaan-dev/gateway/jaeger-route.yaml'));
  assert.ok(externalUrl, 'Kiali is given a URL a browser reaches Jaeger at');
  assert.deepEqual([new URL(externalUrl).hostname], route.spec.hostnames);
});

test('Grafana’s admin password is a Secret in git, not a value', () => {
  const grafana = addons.find((d) => d.metadata.name === 'istio-addon-grafana');
  const values = parseYaml(grafana.spec.source.helm.values);
  assert.equal(values.adminPassword, undefined);
  const { existingSecret, userKey, passwordKey } = values.admin;
  const [secret] = readYamlDocuments(join(ROOT, 'environments/osaan-dev/secrets/grafana.enc.yaml'));
  assert.equal(secret.metadata.name, existingSecret);
  assert.equal(secret.metadata.namespace, grafana.spec.destination.namespace);
  assert.deepEqual(Object.keys(secret.stringData).sort(), [passwordKey, userKey].sort());
});
