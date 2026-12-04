// Runs once when the server starts. It starts the trace export when
// TRACING_ENDPOINT is set (see `startTracing`). With sign-in on, it creates
// Better Auth's tables in PostgreSQL (see `provisionAuthSchema`) in the background, so that
// the first sign-in does not wait for it and the server does not wait for
// PostgreSQL. A request that comes first provisions it itself, and one that
// fails is retried here every few seconds.
const RETRY_MS = 5_000;
const ATTEMPTS = 24;

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startTracing } = await import('./lib/tracing');
  startTracing(process.env.TRACING_ENDPOINT);
  const { isKeycloakEnabled } = await import('./lib/config');
  if (!isKeycloakEnabled) return;
  const { getAuth } = await import('./lib/auth');

  void (async () => {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        await getAuth();
        return;
      } catch {
        // getAuth has logged why
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  })();
}
