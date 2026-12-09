// The auth schema is provisioned in the background, so neither startup nor the first sign-in waits
// for PostgreSQL; a request that comes first provisions it itself.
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
