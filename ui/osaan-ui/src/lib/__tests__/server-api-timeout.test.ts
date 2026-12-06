// @vitest-environment node
// A service that takes the request and never answers must not hold the route handler: the call
// ends with UpstreamUnavailableError (a retryable 503) once the configured time has run out.
import { delay, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/test/mocks/server';

const SERVICE = 'http://service.test';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('fetchWithAuth', () => {
  it('gives up on a service that never answers once the configured time has run out', async () => {
    server.use(http.get(`${SERVICE}/v1/skills`, () => delay('infinite')));
    // The setting is read when the module is loaded
    vi.resetModules();
    vi.stubEnv('SERVICE_REQUEST_TIMEOUT_MS', '300');
    const { fetchWithAuth } = await import('@/lib/server-api');
    const { UpstreamUnavailableError } = await import('@/lib/upstream-errors');
    const started = Date.now();

    const error = await fetchWithAuth(SERVICE, '/v1/skills', { accessToken: null }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UpstreamUnavailableError);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
