import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  getCreateSubscriptionMockHandler,
  getDeleteSubscriptionMockHandler,
  getGetSubscriptionsMockHandler,
} from '@/api/generated/subscriptions/subscriptions.msw';
import {
  useCreateSubscription,
  useDeleteSubscription,
  useSubscriptions,
} from '@/hooks/use-subscriptions';
import { Providers } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { mockSubscription } from '@/test/mocks/data';

const GO_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3';

/** The list read and one write in the same tree, as the page uses them, counting the reads. */
function subscriptionReads() {
  const reads = vi.fn();
  server.use(
    getGetSubscriptionsMockHandler(() => {
      reads();
      return [mockSubscription];
    })
  );
  return reads;
}

describe('useSubscriptions', () => {
  it('fetches and returns the subscription list', async () => {
    server.use(getGetSubscriptionsMockHandler([mockSubscription]));

    const { result } = renderHook(() => useSubscriptions(), {
      wrapper: Providers,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0].conditions?.[0].skillName).toBe('Python');
  });
});

describe('useCreateSubscription', () => {
  it('posts the draft and reads the list again', async () => {
    const reads = subscriptionReads();
    const posted = vi.fn();
    server.use(
      getCreateSubscriptionMockHandler(async ({ request }) => {
        posted(await request.json());
        return { ...mockSubscription, conditions: [{ skillId: GO_ID, skillName: 'Go', minRating: 4 }] };
      })
    );

    const { result } = renderHook(
      () => ({ list: useSubscriptions(), create: useCreateSubscription() }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.create.mutate({ conditions: [{ skillId: GO_ID, minRating: 4 }] });

    await waitFor(() => expect(result.current.create.isSuccess).toBe(true));
    expect(result.current.create.data?.conditions?.[0].skillName).toBe('Go');
    expect(posted).toHaveBeenCalledWith({ conditions: [{ skillId: GO_ID, minRating: 4 }] });
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});

describe('useDeleteSubscription', () => {
  it('deletes the subscription at its URL and reads the list again', async () => {
    const reads = subscriptionReads();
    const deleted = vi.fn();
    server.use(
      getDeleteSubscriptionMockHandler((info) => {
        deleted(info.params);
      })
    );

    const { result } = renderHook(
      () => ({ list: useSubscriptions(), remove: useDeleteSubscription() }),
      { wrapper: Providers }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.remove.mutate(mockSubscription.id);

    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    expect(deleted).toHaveBeenCalledWith(expect.objectContaining({ id: mockSubscription.id }));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});
