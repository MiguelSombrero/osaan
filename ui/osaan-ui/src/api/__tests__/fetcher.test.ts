import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetSubscriptionsMockHandler401,
  getGetSubscriptionsMockHandler500,
  getGetSubscriptionsMockHandler503,
  getGetSubscriptionsMockHandler,
} from '@/api/generated/subscriptions/subscriptions.msw';
import { getSubscriptions } from '@/api/generated/subscriptions/subscriptions';
import { redirectToSignIn } from '@/lib/auth/redirect';
import { server } from '@/test/mocks/server';
import { ApiError } from '../fetcher';

vi.mock('@/lib/auth/redirect', () => ({ redirectToSignIn: vi.fn() }));

describe('the generated API client', () => {
  beforeEach(() => {
    vi.mocked(redirectToSignIn).mockReset();
  });

  it('sends the browser to sign in when the session has ended', async () => {
    server.use(
      getGetSubscriptionsMockHandler401({ title: 'Unauthorized', status: 401, detail: 'Authentication required' })
    );

    await expect(getSubscriptions()).rejects.toMatchObject({ status: 401 });

    expect(redirectToSignIn).toHaveBeenCalledOnce();
  });

  it('keeps the session on a retryable 503', async () => {
    server.use(
      getGetSubscriptionsMockHandler503({
        title: 'Service Unavailable',
        status: 503,
        detail: 'Authentication is temporarily unavailable, try again',
      })
    );

    await expect(getSubscriptions()).rejects.toMatchObject({ status: 503 });

    expect(redirectToSignIn).not.toHaveBeenCalled();
  });

  it('throws an ApiError carrying the status and the ProblemDetail of a failure', async () => {
    server.use(getGetSubscriptionsMockHandler500({ title: 'Internal Server Error', status: 500 }));

    const error = await getSubscriptions().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 500,
      message: 'API error 500: Internal Server Error',
      data: { title: 'Internal Server Error', status: 500 },
    });
  });

  it('returns the body of a successful answer', async () => {
    server.use(getGetSubscriptionsMockHandler([]));

    await expect(getSubscriptions()).resolves.toEqual([]);
  });
});
