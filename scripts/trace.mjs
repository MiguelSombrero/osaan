#!/usr/bin/env node
// One request's trace and its log lines, in a few KB. Jaeger 2 answers only on /api/v3 and
// Loki on /loki/api/v1; both are reached through the API server's service proxy, as testkube-api.mjs does.
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { APP_NAMES } from './apps.mjs';
import { CONTEXT } from './lib/cluster.mjs';
import { runMain } from './lib/main-script.mjs';

const GATEWAY = 'istio-ingressgateway';
const GATEWAY_NAMESPACE = 'istio-system';
const MESH_SUFFIX = '.svc.cluster.local';
const INTERNAL = new Set([0, 1]); // OTLP span kinds UNSPECIFIED and INTERNAL
const SERVER = 2; // OTLP span kind
const ERROR = 2; // OTLP status code
const MAX_LOG_LINES = 60;
const MAX_LINE = 300;

// One app has three names. Jaeger: `<app>` for its own spans, `<app>.<ns>.svc.cluster.local` for the mesh's.
// Deployment, which Loki calls service_name: `<app>-dep`.
export function appOf(deployment, serviceName = '') {
  if (serviceName.endsWith(MESH_SUFFIX)) return { app: serviceName.split('.')[0], mesh: true };
  const app = deployment.replace(/-dep$/, '');
  return { app: APP_NAMES.includes(app) ? app : deployment, mesh: false };
}

const text = (attributes, key) => attributes?.find((a) => a.key === key)?.value;
const resourceText = (resource, key) => {
  const value = text(resource.attributes, key);
  return value?.stringValue ?? '';
};

export function spansOf(response) {
  const spans = [];
  for (const block of response.result?.resourceSpans ?? []) {
    const deployment = resourceText(block.resource, 'k8s.deployment.name');
    const namespace = resourceText(block.resource, 'k8s.namespace.name');
    const named = appOf(deployment, resourceText(block.resource, 'service.name'));
    for (const scope of block.scopeSpans) {
      for (const span of scope.spans) {
        const status = text(span.attributes, 'http.status_code')?.stringValue ?? text(span.attributes, 'http.response.status_code')?.intValue;
        spans.push({
          traceId: span.traceId,
          spanId: span.spanId,
          parentId: span.parentSpanId || null,
          name: span.name,
          kind: span.kind ?? 0,
          start: BigInt(span.startTimeUnixNano),
          end: BigInt(span.endTimeUnixNano),
          error: span.status?.code === ERROR,
          httpStatus: status ?? null,
          app: named.app,
          mesh: named.mesh,
          deployment,
          namespace,
        });
      }
    }
  }
  return spans;
}

// Shared Jaeger holds every namespace's spans under the same app names. The gateway serves all of
// them, so its spans stay only in a trace that has a span of the namespace.
export function inNamespace(spans, namespace) {
  const traces = new Set(spans.filter((s) => s.namespace === namespace).map((s) => s.traceId));
  return spans.filter((s) => s.namespace === namespace || (s.namespace === GATEWAY_NAMESPACE && s.deployment === GATEWAY && traces.has(s.traceId)));
}

const ms = (from, to) => Math.round(Number(to - from) / 1e5) / 10;
const byStart = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.spanId.localeCompare(b.spanId));

// Rows in print order. A span of no interest (INTERNAL, not in error) is counted on its nearest shown ancestor.
export function treeRows(spans) {
  const ids = new Set(spans.map((s) => s.spanId));
  const byId = new Map(spans.map((s) => [s.spanId, s]));
  const isRoot = (s) => !s.parentId || !ids.has(s.parentId);
  const shown = (s) => s.error || !INTERNAL.has(s.kind) || isRoot(s);
  const shownParent = (s) => {
    let parent = s.parentId && byId.get(s.parentId);
    while (parent && !shown(parent)) parent = parent.parentId && byId.get(parent.parentId);
    return parent || null;
  };

  const children = new Map();
  const hidden = new Map();
  for (const s of spans) {
    const parent = shownParent(s);
    if (shown(s)) children.set(parent?.spanId ?? null, [...(children.get(parent?.spanId ?? null) ?? []), s]);
    else if (parent) hidden.set(parent.spanId, (hidden.get(parent.spanId) ?? 0) + 1);
  }

  const rows = [];
  const walk = (parentId, depth) => {
    for (const s of (children.get(parentId) ?? []).sort(byStart)) {
      rows.push({ depth, kind: s.kind, app: s.app, mesh: s.mesh, name: s.name, error: s.error, httpStatus: s.httpStatus, durationMs: ms(s.start, s.end), hidden: hidden.get(s.spanId) ?? 0 });
      walk(s.spanId, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

const describe = (row) => `${row.app}${row.mesh ? ' (mesh)' : ''} ${row.name}`;
const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);
const isoOf = (nanos) => new Date(Number(nanos / 1_000_000n)).toISOString();

export function formatTree(rows) {
  return rows.map((row) => {
    const marks = [`${row.durationMs}ms`, row.httpStatus, row.error ? 'ERROR' : null, row.hidden ? `+${row.hidden} internal` : null];
    return `${'  '.repeat(row.depth)}${clip(describe(row), 90)}  ${marks.filter(Boolean).join(' ')}`;
  });
}

// One entry per trace, errors first, then the newest.
export function summarize(spans) {
  const traces = new Map();
  for (const s of spans) traces.set(s.traceId, [...(traces.get(s.traceId) ?? []), s]);
  return [...traces].map(([traceId, own]) => {
    const start = own.reduce((min, s) => (s.start < min ? s.start : min), own[0].start);
    const end = own.reduce((max, s) => (s.end > max ? s.end : max), own[0].end);
    const rows = treeRows(own);
    // The gateway's and the mesh's spans all read alike: the request is what the first app answered
    const request = rows.find((row) => row.kind === SERVER && !row.mesh && row.app !== GATEWAY) ?? rows[0];
    return { traceId, start: isoOf(start), startNanos: start, root: describe(request), durationMs: ms(start, end), spans: own.length, error: own.some((s) => s.error) };
  }).sort((a, b) => Number(b.error) - Number(a.error) || (a.startNanos < b.startNanos ? 1 : -1));
}

export function formatSummary(t) {
  return `${t.traceId}  ${t.start}  ${clip(t.root, 70)}  ${t.durationMs}ms  ${t.spans} spans  ${t.error ? 'ERROR' : 'ok'}`;
}

// Spring prints `<time> LEVEL <pid> --- [app] [thread] [traceId-spanId] logger : message`; the admin backend logs JSON.
const SPRING = /^\S+\s+(\w+) \d+ --- \[[^\]]*\] \[[^\]]*\] \[[0-9a-f]{32}-[0-9a-f]{16}\] (\S+)\s+: (.*)$/s;
export function shortLine(message, traceId) {
  const spring = SPRING.exec(message);
  const line = spring ? `${spring[1]} ${spring[2]}: ${spring[3]}` : message.replace(`,"traceId":"${traceId}"`, '');
  return clip(line.trim(), MAX_LINE);
}

export function logLines(response, traceId) {
  const lines = [];
  for (const stream of response.data?.result ?? []) {
    const { app } = appOf(stream.stream.k8s_deployment_name ?? stream.stream.service_name ?? '');
    for (const [time, message] of stream.values) {
      if (message.includes(traceId)) lines.push({ time, app, message });
    }
  }
  return lines.sort((a, b) => (BigInt(a.time) < BigInt(b.time) ? -1 : BigInt(a.time) > BigInt(b.time) ? 1 : 0));
}

// ---- the cluster ----

function proxyGet(context, service, path) {
  const url = `/api/v1/namespaces/${GATEWAY_NAMESPACE}/services/${service}/proxy${path}`;
  try {
    const out = execFileSync('kubectl', ['--context', context, 'get', '--raw', url], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return JSON.parse(out);
  } catch (error) {
    // Jaeger answers 404 for a search that finds nothing and for a trace it does not hold
    if (String(error.stderr).includes('NotFound')) return null;
    throw new Error(`kubectl --context ${context} get --raw ${url}: ${error.stderr || error.message}`);
  }
}

const jaeger = (context, path) => proxyGet(context, 'jaeger:16686', `/api/v3${path}`);
const loki = (context, query, startNanos, endNanos) =>
  proxyGet(context, 'loki:3100', `/loki/api/v1/query_range?${new URLSearchParams({ query, start: String(startNanos), end: String(endNanos), limit: '200', direction: 'forward' })}`);

const SEARCH_WINDOW_HOURS = 6;
const SEARCH_DEPTH = 50;
const LISTED = 20;

export function recentTraces(context, app, namespace) {
  const now = Date.now();
  const params = new URLSearchParams({
    'query.service_name': app,
    'query.start_time_min': new Date(now - SEARCH_WINDOW_HOURS * 3600_000).toISOString(),
    'query.start_time_max': new Date(now).toISOString(),
    'query.search_depth': String(SEARCH_DEPTH),
  });
  const found = jaeger(context, `/traces?${params}`);
  return summarize(inNamespace(spansOf(found ?? {}), namespace)).slice(0, LISTED);
}

export function traceWithLogs(context, traceId, namespace) {
  const spans = inNamespace(spansOf(jaeger(context, `/traces/${traceId}`) ?? {}), namespace);
  if (spans.length === 0) return { spans, lines: [] };
  const slack = 5_000_000_000n;
  const from = spans.reduce((min, s) => (s.start < min ? s.start : min), spans[0].start) - slack;
  const to = spans.reduce((max, s) => (s.end > max ? s.end : max), spans[0].end) + 60n * slack;
  const queries = [
    `{k8s_namespace_name=${JSON.stringify(namespace)}} |= ${JSON.stringify(traceId)}`,
    `{k8s_namespace_name=${JSON.stringify(GATEWAY_NAMESPACE)},k8s_deployment_name=${JSON.stringify(GATEWAY)}} |= ${JSON.stringify(traceId)}`,
  ];
  const lines = queries.flatMap((query) => logLines(loki(context, query, from, to) ?? {}, traceId));
  return { spans, lines: lines.sort((a, b) => (BigInt(a.time) < BigInt(b.time) ? -1 : 1)) };
}

function main(argv) {
  const { values: { id, app, ns: namespace = 'osaan-dev', context = CONTEXT } } = parseArgs({
    args: argv,
    options: { id: { type: 'string' }, app: { type: 'string' }, ns: { type: 'string' }, context: { type: 'string' } },
  });
  if (!id === !app) {
    console.error('Usage: make trace ID=<traceId> | make trace APP=<name> [NS=<namespace>]');
    process.exit(2);
  }

  if (app) {
    if (!APP_NAMES.includes(app)) {
      console.error(`${app} is not an app of apps.json: ${APP_NAMES.join(', ')}.`);
      process.exit(2);
    }
    const traces = recentTraces(context, app, namespace);
    if (traces.length === 0) console.log(`Jaeger holds no trace of ${app} in ${namespace}. It keeps only the latest traces in memory.`);
    for (const trace of traces) console.log(formatSummary(trace));
    return;
  }

  if (!/^[0-9a-f]{32}$/.test(id)) {
    console.error(`${id} is not a trace ID: 32 hex digits.`);
    process.exit(2);
  }
  const { spans, lines } = traceWithLogs(context, id, namespace);
  if (spans.length === 0) {
    // The in-memory store keeps the latest few thousand traces, which health probes fill within minutes
    console.error(`Jaeger holds no span of trace ${id} in ${namespace}. It keeps only the latest traces in memory, so ask soon after the request.`);
    process.exit(1);
  }
  const [summary] = summarize(spans);
  console.log(`${summary.traceId}  ${summary.start}  ${summary.durationMs}ms  ${summary.spans} spans${summary.error ? '  ERROR' : ''}`);
  for (const row of formatTree(treeRows(spans))) console.log(row);
  console.log(`\nLogs (${lines.length}):`);
  for (const line of lines.slice(0, MAX_LOG_LINES)) console.log(`${isoOf(BigInt(line.time)).slice(11)}  ${line.app}  ${shortLine(line.message, id)}`);
  if (lines.length > MAX_LOG_LINES) console.log(`… ${lines.length - MAX_LOG_LINES} more`);
}

runMain(import.meta.url, 'trace', main);
