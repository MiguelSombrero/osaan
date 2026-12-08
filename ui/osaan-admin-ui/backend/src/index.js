import dotenv from 'dotenv';
import { promisify } from 'node:util';

if (process.env.NODE_ENV !== 'production') {
  dotenv.config({ path: '.env.' + (process.env.NODE_ENV || 'development') });
}

const { appConfig } = await import('./config/env.js');
const tracing = process.env.NODE_ENV !== 'development' ? await import('./tracing.js') : undefined;
const { app } = await import('./server.js');
const { redis } = await import('./config/redis.js');

console.log('Environment:', appConfig.env);

const server = app.listen(appConfig.port, () => {
  console.log('Server listening on port:', server.address().port);
});

process.once('SIGTERM', async () => {
  // close() ends only the connections idle at this moment. One answered later
  // would hold the process until its client gives it up.
  server.keepAliveTimeout = 1;
  try {
    await promisify(server.close.bind(server))();
  } catch (error) {
    console.error('[Shutdown] Failed to drain HTTP server', error);
    process.exitCode = 1;
  }
  const results = await Promise.allSettled([
    tracing?.sdk.shutdown(),
    redis?.isOpen ? redis.close() : undefined,
  ]);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[Shutdown] Failed to close a resource', result.reason);
      process.exitCode = 1;
    }
  }
});
