// Imported before the app (see index.js), so instrumentation patches every
// module the app imports after it.
import { register } from 'node:module';
import { trace } from '@opentelemetry/api';
import autoInstrumentations from '@opentelemetry/auto-instrumentations-node';
import { CompositePropagator, W3CTraceContextPropagator } from '@opentelemetry/core';
import { ZipkinExporter } from '@opentelemetry/exporter-zipkin';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { B3Propagator } from '@opentelemetry/propagator-b3';
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';

const { getNodeAutoInstrumentations } = autoInstrumentations;

// The app is ES modules: without this loader hook no import is patched,
// and the backend sends no trace context downstream
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

const serviceName = 'osaan-admin-backend';

// Probes and Prometheus scrapes are not traced
const UNTRACED_PATHS = /^\/(health|metrics)(\?|$)/;

const resource = defaultResource().merge(resourceFromAttributes({ 'service.name': serviceName }));

const zipkinEndpoint = process.env.TRACING_ENDPOINT || 'http://zipkin-server:9411/api/v2/spans';

const provider = new NodeTracerProvider({
  resource,
  spanProcessors: [new BatchSpanProcessor(new ZipkinExporter({ url: zipkinEndpoint }))],
});

provider.register({
  // W3C trace context for the services (Micrometer Tracing's default), and
  // B3 for the Istio sidecars, which trace with Zipkin
  propagator: new CompositePropagator({
    propagators: [new W3CTraceContextPropagator(), new B3Propagator()],
  }),
});

registerInstrumentations({
  tracerProvider: provider,
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: req => UNTRACED_PATHS.test(req.url ?? ''),
      },
    }),
  ],
});

export const tracer = trace.getTracer(serviceName);

console.log('Tracing initialized for', serviceName, '->', zipkinEndpoint);
