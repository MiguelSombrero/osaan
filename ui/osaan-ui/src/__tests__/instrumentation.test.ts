// @vitest-environment node
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { SpanKind, context, trace } from '@opentelemetry/api';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { server as mswServer } from '@/test/mocks/server';

// The server with tracing on, as in k3d: the instrumentation hook exports to a
// stand-in for the OpenTelemetry Collector's OTLP/HTTP endpoint, and calls a
// stand-in for a service.

interface ExportedSpan {
  name: string;
  traceId: string;
  serviceName: string;
}

let collector: Server;
let service: Server;
let collectorUrl: string;
let serviceUrl: string;
const exported: ExportedSpan[] = [];
const serviceRequests: IncomingMessage[] = [];

function listen(server: Server): Promise<string> {
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      resolve(`http://127.0.0.1:${port}`);
    })
  );
}

async function exportedSpans(done: (spans: ExportedSpan[]) => boolean): Promise<ExportedSpan[]> {
  for (let attempt = 0; attempt < 100 && !done(exported); attempt++) await sleep(100);
  return exported;
}

beforeAll(async () => {
  // MSW would answer the requests to the stand-ins with an error
  mswServer.close();
  collector = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      for (const { resource, scopeSpans } of JSON.parse(body).resourceSpans) {
        const serviceName = resource.attributes.find(
          (a: { key: string }) => a.key === 'service.name'
        )?.value.stringValue;
        for (const span of scopeSpans.flatMap((scope: { spans: ExportedSpan[] }) => scope.spans)) {
          exported.push({ name: span.name, traceId: span.traceId, serviceName });
        }
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
  });
  service = createServer((req, res) => {
    serviceRequests.push(req);
    res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
  });
  collectorUrl = await listen(collector);
  serviceUrl = await listen(service);

  vi.stubEnv('NEXT_RUNTIME', 'nodejs');
  vi.stubEnv('TRACING_ENDPOINT', `${collectorUrl}/v1/traces`);
  vi.stubEnv('OTEL_BSP_SCHEDULE_DELAY', '100');
  const { register } = await import('../instrumentation');
  await register();
});

afterAll(async () => {
  await new Promise((resolve) => collector.close(resolve));
  await new Promise((resolve) => service.close(resolve));
  vi.unstubAllEnvs();
});

describe('the instrumentation hook', () => {
  it('exports the server’s spans over OTLP, as osaan-ui', async () => {
    const tracer = trace.getTracer('test');
    const span = tracer.startSpan('GET /skills', { kind: SpanKind.SERVER });
    span.end();

    const spans = await exportedSpans((all) => all.some((s) => s.name === 'GET /skills'));
    expect(spans.find((s) => s.name === 'GET /skills')?.serviceName).toBe('osaan-ui');
  });

  it('puts the trace on a service call, so the service continues it', async () => {
    const tracer = trace.getTracer('test');
    const parent = tracer.startSpan('GET /api/skills', { kind: SpanKind.SERVER });
    await context.with(trace.setSpan(context.active(), parent), () => fetch(`${serviceUrl}/v1/skills`));
    parent.end();

    const traceparent = serviceRequests.at(-1)?.headers.traceparent;
    expect(traceparent).toMatch(new RegExp(`^00-${parent.spanContext().traceId}-[0-9a-f]{16}-01$`));
    const spans = await exportedSpans((all) =>
      all.some((s) => s.name === 'GET /api/skills') && all.some((s) => s.name === 'GET')
    );
    expect(spans.filter((s) => s.traceId === parent.spanContext().traceId)).toHaveLength(2);
  });

  it('leaves the kubelet’s probes out', async () => {
    const tracer = trace.getTracer('test');
    // As Next.js starts a request's span: named "GET", the target an attribute
    const probe = { kind: SpanKind.SERVER, attributes: { 'http.target': '/api/health' } };
    tracer.startSpan('GET probe', probe).end();
    tracer.startSpan('GET /api/after-probe', { kind: SpanKind.SERVER }).end();

    // Spans export in order: once the later one has arrived, the probe's would have
    const spans = await exportedSpans((all) => all.some((s) => s.name === 'GET /api/after-probe'));
    expect(spans.map((s) => s.name)).not.toContain('GET probe');
  });
});
