// Imported before the app (see index.js), so instrumentation patches every
// module the app imports after it.
import { register } from 'node:module';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { CompositePropagator, W3CTraceContextPropagator } from '@opentelemetry/core';
import { ZipkinExporter } from '@opentelemetry/exporter-zipkin';
import { B3Propagator } from '@opentelemetry/propagator-b3';
import { NodeSDK } from '@opentelemetry/sdk-node';

// The app is ES modules: without this loader hook no import is patched,
// and the backend sends no trace context downstream
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

const serviceName = 'osaan-admin-backend';

// Probes and Prometheus scrapes are not traced
const UNTRACED_PATHS = /^\/(health|metrics)(\?|$)/;

const zipkinEndpoint = process.env.TRACING_ENDPOINT || 'http://zipkin-server:9411/api/v2/spans';

export const sdk = new NodeSDK({
  serviceName,
  traceExporter: new ZipkinExporter({ url: zipkinEndpoint }),
  // W3C trace context for the services (Micrometer Tracing's default), and
  // B3 for the Istio sidecars, which trace with Zipkin
  textMapPropagator: new CompositePropagator({
    propagators: [new W3CTraceContextPropagator(), new B3Propagator()],
  }),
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

console.log('Tracing initialized for', serviceName, '->', zipkinEndpoint);
