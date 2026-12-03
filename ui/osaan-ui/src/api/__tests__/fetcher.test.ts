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
      getGetSubscriptionsMockHandler401({ error: 'Unauthorized', message: 'Authentication required' })
    );

    await expect(getSubscriptions()).rejects.toMatchObject({ status: 401 });

    expect(redirectToSignIn).toHaveBeenCalledOnce();
  });

  it('keeps the session on a retryable 503 and shows the message', async () => {
    server.use(
      getGetSubscriptionsMockHandler503({
        error: 'ServiceUnavailable',
        message: 'Authentication is temporarily unavailable, try again',
      })
    );

    await expect(getSubscriptions()).rejects.toMatchObject({
      status: 503,
      message: 'Authentication is temporarily unavailable, try again',
    });

    expect(redirectToSignIn).not.toHaveBeenCalled();
  });

  it('throws an ApiError carrying the status and body of a failure', async () => {
    server.use(getGetSubscriptionsMockHandler500({ error: 'Failed to fetch subscriptions' }));

    const error = await getSubscriptions().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 500,
      message: 'API error: Internal Server Error',
      data: { error: 'Failed to fetch subscriptions' },
    });
  });

  it('returns the body of a successful answer', async () => {
    server.use(getGetSubscriptionsMockHandler([]));

    await expect(getSubscriptions()).resolves.toEqual([]);
  });
});
