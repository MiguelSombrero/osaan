// Traces travel one way: the services, both UI backends and the mesh's
// proxies send OTLP to the OpenTelemetry Collector, which forwards to Jaeger.
// These are the agreements between files whose breaking would show only as
// missing traces in the cluster, and a Zipkin exporter that would send them
// past the Collector.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseYaml, readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const application = (file) => readYamlDocuments(join(ROOT, file)).find((d) => d.kind === 'Application');

const collector = application('argocd/apps/otel-collector-app.yaml');
const collectorValues = parseYaml(collector.spec.source.helm.values);
const collectorHost = `${collectorValues.fullnameOverride}.${collector.spec.destination.namespace}`;
// The chart's receiver ports, OTLP's own defaults
const OTLP_GRPC = 4317;
const OTLP_HTTP = 4318;
const TRACES_URL = `http://${collectorHost}:${OTLP_HTTP}/v1/traces`;

test('nothing exports to a Zipkin endpoint', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  const found = tracked
    .filter((f) => statSync(join(ROOT, f), { throwIfNoEntry: false })?.isFile())
    // The task files are history; lockfiles list what the OpenTelemetry SDK
    // bundles, which nothing configures
    .filter((f) => !f.startsWith('docs/') && !f.endsWith('package-lock.json') && f !== 'scripts/tracing.test.mjs')
    .filter((f) =>
      readFileSync(join(ROOT, f), 'utf8')
        .split('\n')
        // The Collector chart's own Zipkin receiver and port are switched off by name
        .filter((line) => !/^\s*zipkin:\s*(null)?\s*$/.test(line))
        .some((line) => /zipkin|:9411\b|\/api\/v2\/spans/i.test(line))
    );
  assert.deepEqual(found, []);
});

test('every trace exporter is pointed at the Collector’s OTLP/HTTP traces URL', () => {
  const valuesDir = 'environments/osaan-dev/values';
  const configured = readdirSync(join(ROOT, valuesDir))
    .map((f) => [f, read(`${valuesDir}/${f}`).match(/^\s*TRACING_ENDPOINT:\s*(\S+)/m)?.[1]])
    .filter(([, endpoint]) => endpoint !== undefined);
  // The four services, the admin backend and osaan-ui
  assert.deepEqual(configured.map(([f]) => f).sort(), [
    'competence-matching-service.yaml',
    'competence-profile-service.yaml',
    'employee-service.yaml',
    'osaan-admin-backend.yaml',
    'osaan-ui.yaml',
    'skill-catalog-service.yaml',
  ]);
  for (const [file, endpoint] of configured) assert.equal(endpoint, TRACES_URL, file);
  // What a service or the admin backend uses when nothing sets it
  assert.ok(read('microservices/osaan-core/src/main/resources/osaan-defaults.yaml').includes(`\${TRACING_ENDPOINT:${TRACES_URL}}`));
  assert.ok(read('ui/osaan-admin-ui/backend/src/tracing.js').includes(`'${TRACES_URL}'`));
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
  const { pipelines } = collectorValues.config.service;
  assert.deepEqual(pipelines.traces.receivers, ['otlp']);
  assert.deepEqual(pipelines.traces.exporters, ['otlp_grpc/jaeger']);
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
