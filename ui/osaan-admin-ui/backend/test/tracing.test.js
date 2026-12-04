// The backend with tracing on, as in k3d, exporting to a stand-in for the
// OpenTelemetry Collector's OTLP/HTTP endpoint.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { fakeUpstream, listen, loadApp } from './helpers.js';

// OTLP span kinds
const SERVER = 2;
const CLIENT = 3;

const W3C_TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-01$/;

let collector;
let upstream;
let app;
const deprecations = [];
const trackLoaderDeprecation = warning => {
  if (warning.code === 'DEP0205') deprecations.push(warning.message);
};

before(async () => {
  collector = await fakeCollector();
  upstream = await fakeUpstream();
  process.env.TRACING_ENDPOINT = `${collector.url}/v1/traces`;
  process.env.OTEL_PROPAGATORS = 'tracecontext,baggage,b3';
  process.on('warning', trackLoaderDeprecation);
  await import('../src/tracing.js');
  app = await loadApp(upstream.url);
});

after(async () => {
  process.off('warning', trackLoaderDeprecation);
  await app?.close();
  await upstream?.close();
  await collector?.close();
});

test(
  'a skill request is one trace that carries on into the skill catalog',
  { timeout: 20_000 },
  async () => {
    await fetch(`${app.url}/health`);
    await fetch(`${app.url}/metrics`);
    const res = await fetch(`${app.url}/api/v1/skills?query=ja`);
    assert.equal(res.status, 200);

    // The skill catalog reads W3C trace context (Micrometer Tracing's default)
    const { traceparent, b3 } = upstream.requests.at(-1).headers;
    assert.match(traceparent ?? '', W3C_TRACEPARENT, 'the backend sent no W3C traceparent');
    const [, traceId, parentSpanId] = traceparent.match(W3C_TRACEPARENT);
    assert.equal(b3, `${traceId}-${parentSpanId}-1`, 'B3 must carry the same trace context');

    const spans = await collector.spansUntil(all =>
      all.some(span => span.kind === SERVER && span.traceId === traceId)
    );
    const trace = spans.filter(span => span.traceId === traceId);
    assert.ok(
      trace.every(span => span.serviceName === 'osaan-admin-backend'),
      JSON.stringify(trace.map(span => span.serviceName))
    );
    const server = trace.find(span => span.kind === SERVER);
    const client = trace.find(span => span.kind === CLIENT && span.spanId === parentSpanId);
    assert.ok(client, 'no client span is the parent the skill catalog was sent');
    assert.match(server.name, /^GET/);

    // The test's own fetch() calls are traced too, in this process: leave them out
    const ownCalls = span => span.kind === CLIENT && span.attributes['url.full']?.startsWith(app.url);
    const probes = spans.filter(
      span =>
        !ownCalls(span) &&
        Object.values(span.attributes).some(value => /^\/(health|metrics)\b/.test(value))
    );
    assert.deepEqual(probes, [], '/health and /metrics made spans');
    assert.deepEqual(deprecations, [], 'initializing tracing emitted DEP0205');
  }
);

// Collects the spans the backend posts to /v1/traces as OTLP JSON, each with
// its resource's service name and its attributes as a plain object
async function fakeCollector() {
  const spans = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      for (const { resource, scopeSpans } of JSON.parse(body).resourceSpans) {
        const serviceName = resource.attributes.find(a => a.key === 'service.name')?.value.stringValue;
        for (const span of scopeSpans.flatMap(scope => scope.spans)) {
          const attributes = Object.fromEntries(
            (span.attributes ?? []).map(a => [a.key, a.value.stringValue ?? a.value.intValue])
          );
          spans.push({ ...span, serviceName, attributes });
        }
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
  });
  const url = await listen(server);
  return {
    url,
    close: () => new Promise(resolve => server.close(resolve)),
    async spansUntil(done) {
      while (!done(spans)) await sleep(100);
      return spans;
    },
  };
}
