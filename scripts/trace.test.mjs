import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { matchesGlob } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_NAMES } from './apps.mjs';
import { inNamespace, logLines, spansOf, summarize, traceWithLogs, treeRows } from './trace.mjs';
import { parseYaml, readYaml } from './test-support/read-yaml.mjs';

// Recorded from osaan-dev on 2026-12-11 and trimmed to the fields the script reads:
// Jaeger's /api/v3 search response holds two traces, both with the mesh's spans,
// and Loki's holds four lines of one window, three of them of one trace.
const recorded = (name) => JSON.parse(readFileSync(new URL(`./test-support/trace/${name}`, import.meta.url), 'utf8'));
const jaeger = recorded('jaeger-search.json');
const loki = recorded('loki-lines.json');

const UI_TRACE = 'c2092d22e40b737609e6474d5858667a'; // osaan-ui -> competence-matching-service -> skill-catalog-service
const NOT_FOUND_TRACE = 'bcaab2fb1631be5319578706d99a2659'; // admin backend asking for a skill that does not exist
const DELETE_TRACE = '47b10e9ca71102e35a937cd710f3e405';

const rowsOf = (traceId, spans = spansOf(jaeger)) => treeRows(spans.filter((s) => s.traceId === traceId));
const label = (row) => `${row.app}${row.mesh ? ' (mesh)' : ''} ${row.name}`;

test('a trace is one tree in parent order, each span named by its apps.json app', () => {
  const rows = rowsOf(UI_TRACE);
  const apps = new Set(rows.map((row) => row.app));
  for (const app of ['osaan-ui', 'competence-matching-service', 'skill-catalog-service']) assert.ok(apps.has(app), app);
  // Jaeger names the same app three ways; none of them is printed
  for (const row of rows) {
    assert.ok(APP_NAMES.includes(row.app) || row.app === 'istio-ingressgateway', `${row.app} is no app`);
  }
  assert.equal(rows.filter((row) => row.depth === 0).length, 1, 'one root');
  assert.equal(label(rows[0]), 'istio-ingressgateway osaan-ui.osaan-dev.svc.cluster.local:80/*');

  // The call chain, each hop deeper than the one before: a child never precedes its parent
  const server = (app) => rows.findIndex((row) => row.app === app && !row.mesh && row.name.startsWith('http '));
  const matching = server('competence-matching-service');
  const catalog = server('skill-catalog-service');
  assert.ok(matching > 0 && catalog > matching, 'the callee follows its caller');
  assert.ok(rows[catalog].depth > rows[matching].depth);
  const meshOfCatalog = rows.findIndex((row) => row.app === 'skill-catalog-service' && row.mesh);
  assert.ok(meshOfCatalog === catalog - 1 && rows[meshOfCatalog].depth === rows[catalog].depth - 1, 'the mesh sits between caller and callee');
});

test('the spans in error are marked', () => {
  const rows = rowsOf(NOT_FOUND_TRACE);
  const failed = rows.filter((row) => row.error).map(label);
  assert.deepEqual(failed.sort(), [
    'istio-ingressgateway router outbound|80||osaan-admin-backend.osaan-dev.svc.cluster.local; egress',
    'osaan-admin-backend GET',
  ]);
  assert.ok(rowsOf(UI_TRACE).every((row) => !row.error));
});

test('spans that carry no information are counted on the span that shows them, not printed', () => {
  const rows = rowsOf(UI_TRACE);
  const server = rows.find((row) => row.app === 'skill-catalog-service' && row.name === 'http get /v1/skills/{skillId}');
  assert.equal(server.hidden, 5, 'the service span\'s security filters and its "secured request"');
  assert.ok(!rows.some((row) => row.name.startsWith('security filterchain')));
});

test('NS keeps the chosen namespace\'s spans and the ingress gateway\'s', () => {
  const dev = spansOf(jaeger);
  // No request was traced in osaan-staging: its spans are dev's, moved
  const staging = dev.filter((s) => s.namespace === 'osaan-dev').map((s) => ({ ...s, namespace: 'osaan-staging', spanId: `s-${s.spanId}` }));
  const both = [...dev, ...staging];
  const namespacesOf = (spans) => new Set(spans.map((s) => s.namespace));

  assert.deepEqual([...namespacesOf(inNamespace(both, 'osaan-dev'))].sort(), ['istio-system', 'osaan-dev']);
  assert.deepEqual([...namespacesOf(inNamespace(both, 'osaan-staging'))].sort(), ['istio-system', 'osaan-staging']);
  assert.equal(inNamespace(both, 'osaan-staging').filter((s) => s.namespace === 'istio-system').length, dev.filter((s) => s.namespace === 'istio-system').length);
  assert.deepEqual(inNamespace(dev, 'osaan-staging'), [], 'a trace without a span of the namespace is none of its traces');
  assert.ok(inNamespace(dev, 'osaan-dev').every((s) => s.namespace === 'osaan-dev' || s.deployment === 'istio-ingressgateway'));
});

test('a list of traces has one summary each: start, root, duration, span count, error', () => {
  const summaries = summarize(spansOf(jaeger));
  assert.deepEqual(summaries.map((t) => t.traceId), [NOT_FOUND_TRACE, UI_TRACE], 'errors first');
  const [failed, ok] = summaries;
  assert.equal(failed.error, true);
  assert.equal(ok.error, false);
  assert.equal(ok.root, 'osaan-ui POST', 'the first app\'s span, not the gateway\'s or the mesh\'s');
  assert.equal(ok.spans, 38);
  assert.ok(ok.durationMs > 0 && ok.start.endsWith('Z'));
});

test('the log lines of a trace are the lines with its ID, from every app, in time order', () => {
  const lines = logLines(loki, DELETE_TRACE);
  assert.deepEqual(lines.map((l) => l.app), ['competence-matching-service', 'competence-profile-service', 'osaan-admin-backend']);
  assert.ok(lines.every((l) => l.message.includes(DELETE_TRACE)));
  assert.deepEqual(lines.map((l) => l.time), [...lines.map((l) => l.time)].sort());
  assert.equal(logLines(loki, 'f'.repeat(32)).length, 0);
});

test('the Collector tails the Kubernetes logs queried for a staging trace', (t) => {
  const app = readYaml(fileURLToPath(new URL('../argocd/apps/otel-collector-app.yaml', import.meta.url)));
  const { config } = parseYaml(app.spec.source.helm.values);
  const { include } = config.receivers.file_log;
  const staging = structuredClone(jaeger);
  for (const { resource } of staging.result.resourceSpans) {
    const namespace = resource.attributes.find(({ key }) => key === 'k8s.namespace.name');
    if (namespace?.value.stringValue === 'osaan-dev') namespace.value.stringValue = 'osaan-staging';
  }

  const queries = [];
  const kubectl = t.mock.method(childProcess, 'execFileSync', (_command, args) => {
    const url = new URL(args.at(-1), 'http://localhost');
    if (url.pathname.includes('/jaeger:')) return JSON.stringify(staging);
    queries.push(url.searchParams.get('query'));
    return '{}';
  });
  syncBuiltinESMExports();
  t.after(() => {
    kubectl.mock.restore();
    syncBuiltinESMExports();
  });
  traceWithLogs('test-context', UI_TRACE, 'osaan-staging');

  const scopes = queries.map((query) => ({
    namespace: query.match(/k8s_namespace_name="([^"]+)"/)?.[1],
    deployment: query.match(/k8s_deployment_name="([^"]+)"/)?.[1],
  }));
  assert.ok(scopes.some(({ namespace, deployment }) => namespace === 'osaan-staging' && !deployment));
  assert.ok(scopes.some(({ namespace, deployment }) => namespace === 'istio-system' && deployment));
  const paths = scopes.flatMap(({ namespace, deployment }) => deployment
    ? [`/var/log/pods/${namespace}_${deployment}-6d8b7b85c-6tkpn_uid/istio-proxy/0.log`]
    : APP_NAMES.map((app) => `/var/log/pods/${namespace}_${app}-dep-6d8b7b85c-6tkpn_uid/${app}/0.log`));
  assert.deepEqual(paths.filter((path) => !include.some((glob) => matchesGlob(path, glob))), [], 'queried logs missing from the Collector');
  const platformLogs = [
    '/var/log/pods/osaan-staging_mailpit-dep-6d8b7b85c-6tkpn_uid/mailpit/0.log',
    '/var/log/pods/istio-system_loki-0_uid/loki/0.log',
  ];
  assert.deepEqual(platformLogs.filter((path) => include.some((glob) => matchesGlob(path, glob))), [], 'unrelated platform logs reached the Collector');
});
