import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { AuthUnavailableError, SignInRequiredError } from '@/lib/auth/errors';
import { UpstreamError, UpstreamUnavailableError } from '@/lib/upstream-errors';
import { AUTH_PROBLEMS } from '@/test/auth-problems';
import { GET, POST } from '../route';

// The routes answer an authentication failure as one, not as a failed upstream call
describe('a route when the session or the service fails', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('answers 401 when sign-in is required', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new SignInRequiredError());

    const response = await GET(new NextRequest('http://localhost/api/subscriptions'));

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toEqual({ ...AUTH_PROBLEMS[401], status: 401, detail: expect.any(String) });
  });

  it('answers a retryable 503 when the session could not be checked', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new AuthUnavailableError());

    const response = await POST(
      new NextRequest('http://localhost/api/subscriptions', {
        method: 'POST',
        body: JSON.stringify({ conditions: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', minRating: 3 }] }),
      })
    );

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    expect(await response.json()).toEqual({ ...AUTH_PROBLEMS[503], status: 503, detail: expect.any(String) });
  });

  it('answers the sign-in 401 when the service rejects the token', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(401, { title: 'Unauthorized', status: 401 }));

    const response = await GET(new NextRequest('http://localhost/api/subscriptions'));

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  });

  it('passes a service 404 through', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(404, { title: 'Not Found', status: 404 }));

    const response = await GET(new NextRequest('http://localhost/api/subscriptions'));

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  });

  it('answers 503 when the service cannot be reached', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamUnavailableError(new TypeError('fetch failed')));

    const response = await GET(new NextRequest('http://localhost/api/subscriptions'));

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
  });

  it('answers 502 for a failed upstream call', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new UpstreamError(500, { title: 'Internal Server Error', status: 500 }));

    expect((await GET(new NextRequest('http://localhost/api/subscriptions'))).status).toBe(502);
  });
});
