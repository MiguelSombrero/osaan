// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { AuthUnavailableError, SignInRequiredError } from '@/lib/auth/errors';

describe('authFailureResponse', () => {
  it('answers a missing or rejected session with a 401 problem', async () => {
    const response = authFailureResponse(new SignInRequiredError())!;

    expect(response.status).toBe(401);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ title: 'Unauthorized', status: 401 });
  });

  it('answers a session that could not be checked with a retryable 503', async () => {
    const response = authFailureResponse(new AuthUnavailableError())!;

    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    expect(await response.json()).toMatchObject({ title: 'Service Unavailable', status: 503 });
  });

  it('leaves every other error to the route', () => {
    expect(authFailureResponse(new Error('upstream'))).toBeNull();
    expect(authFailureResponse('nope')).toBeNull();
  });
});
