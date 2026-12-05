import { trace } from '@opentelemetry/api';
import { performance } from 'node:perf_hooks';

export function requestLog(req, res, next) {
  const path = req.path;
  if (path === '/health' || path === '/metrics') return next();

  const start = performance.now();
  const traceId = trace.getActiveSpan()?.spanContext().traceId ?? null;
  res.once('close', () => {
    console.log(
      JSON.stringify({
        method: req.method,
        path,
        status: res.headersSent ? res.statusCode : null,
        durationMs: Math.round(performance.now() - start),
        traceId,
      })
    );
  });
  next();
}
