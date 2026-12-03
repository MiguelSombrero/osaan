import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscriptionApi } from '@/lib/api-client';
import { redirectToSignIn } from '@/lib/auth/redirect';
import { server } from '@/test/mocks/server';

vi.mock('@/lib/auth/redirect', () => ({ redirectToSignIn: vi.fn() }));

describe('the API client', () => {
  beforeEach(() => {
    vi.mocked(redirectToSignIn).mockReset();
  });

  it('sends the browser to sign in when the session has ended', async () => {
    server.use(
      http.get('*/api/subscriptions', () =>
        HttpResponse.json({ error: 'Unauthorized', message: 'Authentication required' }, { status: 401 })
      )
    );

    await expect(subscriptionApi.getSubscriptions()).rejects.toMatchObject({ status: 401 });

    expect(redirectToSignIn).toHaveBeenCalledOnce();
  });

  it('keeps the session on a retryable 503 and shows the message', async () => {
    server.use(
      http.get('*/api/subscriptions', () =>
        HttpResponse.json(
          { error: 'ServiceUnavailable', message: 'Authentication is temporarily unavailable, try again' },
          { status: 503 }
        )
      )
    );

    await expect(subscriptionApi.getSubscriptions()).rejects.toMatchObject({
      status: 503,
      message: 'Authentication is temporarily unavailable, try again',
    });

    expect(redirectToSignIn).not.toHaveBeenCalled();
  });
});
