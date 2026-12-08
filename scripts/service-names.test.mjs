// What the Osaan Services are called, and who calls them by that name. These are
// the agreements between files whose breaking would show only in the cluster.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES, effectiveValues, renderApp } from './render-chart.mjs';
import { readYamlDocuments } from './test-support/read-yaml.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const documents = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .flatMap((e) => readYamlDocuments(join(e.parentPath, e.name)));

const apps = APP_NAMES.map((app) => {
  const rendered = renderApp(app);
  return {
    app,
    service: rendered.find((d) => d.kind === 'Service'),
    deployment: rendered.find((d) => d.kind === 'Deployment'),
  };
});

// The waypoint names its spans after the Service, and Kiali looks the traces of a
// service or a workload up by the pods' `app` label. Names that differ show as
// an empty Traces tab and nothing else.
test('every app’s Service is named as the `app` label of its pods, so Kiali finds the traces', () => {
  for (const { app, service, deployment } of apps) {
    assert.equal(service.metadata.name, deployment.spec.template.metadata.labels.app, app);
  }
});

const appServices = apps.map(({ service }) => service.metadata.name);

test('every in-cluster URL an app is given names an app’s Service', () => {
  // A host without a dot is a Service of the app's own namespace
  const urls = APP_NAMES.flatMap((app) =>
    Object.entries(effectiveValues(app).configMap.data)
      .map(([key, value]) => ({ app, key, host: /^https?:\/\/([a-z0-9-]+)(?:[:/]|$)/.exec(value)?.[1] }))
      .filter(({ host }) => host !== undefined));
  assert.ok(urls.length > 0, 'some app calls another');
  for (const { app, key, host } of urls) assert.ok(appServices.includes(host), `${app} ${key} names ${host}`);
});

test('every route into osaan-dev has a backend that is a Service there', () => {
  // The apps' Services, those the environment declares itself, and the one the
  // RabbitMQ operator names after its cluster
  const declared = documents('environments/osaan-dev/platform')
    .filter((d) => d.kind === 'Service' || d.kind === 'RabbitmqCluster')
    .map((d) => d.metadata.name);
  const services = new Set([...appServices, ...declared]);
  const backends = documents('environments/osaan-dev/gateway')
    .filter((d) => d.kind === 'HTTPRoute' && d.metadata.namespace === 'osaan-dev')
    .flatMap((route) => route.spec.rules.flatMap((rule) => rule.backendRefs));
  assert.ok(backends.length > 0, 'osaan-dev has routes');
  for (const { name } of backends) assert.ok(services.has(name), `${name} is a Service of osaan-dev`);
});
