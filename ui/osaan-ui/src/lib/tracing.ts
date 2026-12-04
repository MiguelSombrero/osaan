import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ParentBasedSampler, SamplingDecision, type Sampler } from '@opentelemetry/sdk-trace';

// The kubelet's probes call this every few seconds: not worth a trace each
const PROBE_PATH = /^\/api\/health(\?|$)/;

/** Samples every trace except the one a health probe starts. */
export const traceSampler: Sampler = new ParentBasedSampler({
  root: {
    // Next.js starts a request's span named just "GET", with the target as an attribute
    shouldSample(_context, _traceId, _spanName, _spanKind, attributes) {
      const target = attributes['http.target'] ?? attributes['url.path'];
      const probe = typeof target === 'string' && PROBE_PATH.test(target);
      return {
        decision: probe ? SamplingDecision.NOT_RECORD : SamplingDecision.RECORD_AND_SAMPLED,
      };
    },
    toString: () => 'ProbeFilteringSampler',
  },
});

/**
 * Exports the server's traces as OTLP over HTTP to `endpoint`, the
 * OpenTelemetry Collector's traces URL, or does nothing without one (local
 * development). Next.js records the spans of requests and renders itself; the
 * Undici instrumentation records the calls to the services and puts the trace
 * context in them, so each call continues the trace in the service.
 */
export function startTracing(endpoint: string | undefined): NodeSDK | null {
  if (!endpoint) return null;
  const sdk = new NodeSDK({
    serviceName: 'osaan-ui',
    traceExporter: new OTLPTraceExporter({ url: endpoint }),
    sampler: traceSampler,
    instrumentations: [new UndiciInstrumentation()],
    // Traces only: metrics are not collected and logs go to stdout. Left out,
    // NodeSDK would export both over OTLP to localhost:4318.
    metricReaders: [],
    logRecordProcessors: [],
  });
  sdk.start();
  return sdk;
}
