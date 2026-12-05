import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server-api', () => ({
  fetchWithAuth: vi.fn(),
}));

import { fetchWithAuth } from '@/lib/server-api';
import { AuthUnavailableError, SignInRequiredError } from '@/lib/auth/errors';
import { GET, POST } from '../route';

// The routes answer an authentication failure as one, not as a failed upstream call
describe('a route when the session cannot give a token', () => {
  beforeEach(() => {
    vi.mocked(fetchWithAuth).mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('answers 401 when sign-in is required', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new SignInRequiredError());

    const response = await GET(new NextRequest('http://localhost/api/subscriptions'));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized', message: 'Authentication required' });
  });

  it('answers a retryable 503 when the session could not be checked', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new AuthUnavailableError());

    const response = await POST(
      new NextRequest('http://localhost/api/subscriptions', {
        method: 'POST',
        body: JSON.stringify({ skill: 'Java', rating: 3 }),
      })
    );

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
  });

  it('still answers 500 for a failed upstream call', async () => {
    vi.mocked(fetchWithAuth).mockRejectedValue(new Error('upstream down'));

    expect((await GET(new NextRequest('http://localhost/api/subscriptions'))).status).toBe(500);
  });
});
