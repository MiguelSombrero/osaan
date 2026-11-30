// The backend with tracing on, as in k3d, exporting to a stand-in for
// Jaeger's Zipkin endpoint.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { fakeUpstream, listen, loadApp } from './helpers.js';

const W3C_TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-01$/;

let collector;
let upstream;
let app;

before(async () => {
  collector = await fakeZipkin();
  upstream = await fakeUpstream();
  process.env.TRACING_ENDPOINT = `${collector.url}/api/v2/spans`;
  await import('../src/tracing.js');
  app = await loadApp(upstream.url);
});

after(async () => {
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
    const traceparent = upstream.requests.at(-1).headers.traceparent;
    assert.match(traceparent ?? '', W3C_TRACEPARENT, 'the backend sent no W3C traceparent');
    const [, traceId, parentSpanId] = traceparent.match(W3C_TRACEPARENT);

    const spans = await collector.spansUntil(all =>
      all.some(span => span.kind === 'SERVER' && span.traceId === traceId)
    );
    const trace = spans.filter(span => span.traceId === traceId);
    assert.ok(
      trace.every(span => span.localEndpoint.serviceName === 'osaan-admin-backend'),
      JSON.stringify(trace.map(span => span.localEndpoint))
    );
    const server = trace.find(span => span.kind === 'SERVER');
    const client = trace.find(span => span.kind === 'CLIENT' && span.id === parentSpanId);
    assert.ok(client, 'no client span is the parent the skill catalog was sent');
    assert.match(server.name, /^GET/);

    // The test's own fetch() calls are traced too, in this process: leave them out
    const ownCalls = span => span.kind === 'CLIENT' && span.tags['url.full']?.startsWith(app.url);
    const probes = spans.filter(
      span =>
        !ownCalls(span) &&
        Object.values(span.tags ?? {}).some(value => /^\/(health|metrics)\b/.test(value))
    );
    assert.deepEqual(probes, [], '/health and /metrics made spans');
  }
);

// Collects the spans the backend posts to /api/v2/spans
async function fakeZipkin() {
  const spans = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      spans.push(...JSON.parse(body));
      res.writeHead(202).end();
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
