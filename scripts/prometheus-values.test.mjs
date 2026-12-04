import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

// What iteration 1 task 15 chose: Prometheus keeps a day of what Kiali and
// Grafana read, and of the annotated pods' metrics.
const RETENTION = '1d';
// Chart jobs nothing reads: the Kubernetes API server, etcd and kubelet
// histograms, the cluster state and node exporters, and Prometheus itself.
const DROPPED_JOBS = [
  'prometheus',
  'kubernetes-api-servers',
  'kubernetes-nodes',
  'kubernetes-service-endpoints',
  'kubernetes-service-endpoints-slow',
  'kubernetes-services',
  'prometheus-pushgateway',
];
// Exporters that only the dropped jobs would scrape.
const DROPPED_SUBCHARTS = ['alertmanager', 'kube-state-metrics', 'prometheus-node-exporter', 'prometheus-pushgateway'];
// The only cAdvisor metrics Kiali queries (its Mesh page and runtime dashboards).
const CADVISOR_METRICS = ['container_cpu_usage_seconds_total', 'container_memory_working_set_bytes'];

const APPS = fileURLToPath(new URL('../argocd/apps/istio-addons-app.yaml', import.meta.url));
let decoder;

before(() => {
  // Let Helm parse the YAML offline, without a cluster or a YAML package.
  decoder = mkdtempSync(join(tmpdir(), 'prometheus-values-'));
  mkdirSync(join(decoder, 'templates'));
  writeFileSync(join(decoder, 'Chart.yaml'), 'apiVersion: v2\nname: decoder\nversion: 0.1.0\n');
  writeFileSync(join(decoder, 'templates/manifest.yaml'), '{{ .Values.manifest | fromYaml | mustToJson }}\n');
});

after(() => {
  if (decoder) rmSync(decoder, { recursive: true, force: true });
});

function parseYaml(text) {
  const file = join(decoder, 'input.yaml');
  writeFileSync(file, text);
  const json = execFileSync('helm', ['template', 'decoder', decoder, '--set-file', `manifest=${file}`], { encoding: 'utf8' });
  return JSON.parse(json.replace(/^---\r?\n# Source: [^\n]*\n/, ''));
}

function prometheusValues() {
  const apps = readFileSync(APPS, 'utf8').split(/^---$/m).map(parseYaml);
  const app = apps.find((a) => a.metadata?.name === 'istio-addon-prometheus');
  assert.ok(app, 'the Prometheus application must be declared');
  return parseYaml(app.spec.source.helm.values);
}

test(`Prometheus keeps ${RETENTION} of metrics`, () => {
  assert.equal(prometheusValues().server?.retention, RETENTION);
});

test('Prometheus leaves out the scrape jobs and exporters nothing reads', () => {
  const values = prometheusValues();
  for (const job of DROPPED_JOBS) assert.equal(values.scrapeConfigs?.[job]?.enabled, false, `${job} must be disabled`);
  for (const chart of DROPPED_SUBCHARTS) assert.equal(values[chart]?.enabled, false, `${chart} must be disabled`);
  assert.equal(values.extraScrapeConfigs, undefined);
});

test('Prometheus still scrapes the annotated pods: Istio, ztunnel, the waypoint and the apps', () => {
  assert.notEqual(prometheusValues().scrapeConfigs?.['kubernetes-pods']?.enabled, false);
});

test('Prometheus keeps only the container metrics Kiali queries from cAdvisor', () => {
  const job = prometheusValues().scrapeConfigs?.['kubernetes-nodes-cadvisor'];
  assert.notEqual(job?.enabled, false);
  const rules = job?.metric_relabel_configs ?? [];
  assert.equal(rules.length, 1);
  const [{ source_labels: sources, action, regex }] = rules;
  assert.deepEqual(sources, ['__name__']);
  assert.equal(action, 'keep');
  // Prometheus anchors the expression at both ends.
  const keeps = new RegExp(`^(?:${regex})$`);
  for (const name of CADVISOR_METRICS) assert.match(name, keeps);
  for (const name of ['container_memory_usage_bytes', 'container_network_receive_bytes_total', 'machine_cpu_cores']) {
    assert.doesNotMatch(name, keeps);
  }
});
