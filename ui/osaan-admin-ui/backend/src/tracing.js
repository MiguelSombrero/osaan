import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { register } from 'import-in-the-middle/register-hooks.mjs';

// index.js loads tracing first so the synchronous hook can instrument the app's imports.
register();

const serviceName = 'osaan-admin-backend';

// Probes and Prometheus scrapes are not traced
const UNTRACED_PATHS = /^\/(health|metrics)(\?|$)/;

// OTLP over HTTP to the OpenTelemetry Collector, which forwards to Jaeger
const tracingEndpoint = process.env.TRACING_ENDPOINT || 'http://otel-collector.istio-system:4318/v1/traces';

export const sdk = new NodeSDK({
  serviceName,
  traceExporter: new OTLPTraceExporter({ url: tracingEndpoint }),
  // The default propagator is W3C trace context, which the services
  // (Micrometer Tracing) and the waypoint (Envoy's OpenTelemetry tracer) read
  // Traces only: metrics are prom-client's /metrics, and logs go to stdout.
  // Left out, NodeSDK would export both over OTLP to localhost:4318.
  metricReaders: [],
  logRecordProcessors: [],
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: req => UNTRACED_PATHS.test(req.url ?? ''),
      },
    }),
  ],
});

sdk.start();

console.log('Tracing initialized for', serviceName, '->', tracingEndpoint);
