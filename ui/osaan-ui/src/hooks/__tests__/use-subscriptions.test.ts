import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import type { ReactNode } from 'react';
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
import { createTestQueryClient } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { mockSubscription } from '@/test/mocks/data';

function createWrapper() {
  const queryClient = createTestQueryClient();
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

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
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0].skill).toBe('python');
  });
});

describe('useCreateSubscription', () => {
  it('posts the draft and reads the list again', async () => {
    const reads = subscriptionReads();
    const posted = vi.fn();
    server.use(
      getCreateSubscriptionMockHandler(async ({ request }) => {
        posted(await request.json());
        return { ...mockSubscription, skill: 'go', rating: 4 };
      })
    );

    const { result } = renderHook(
      () => ({ list: useSubscriptions(), create: useCreateSubscription() }),
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.create.mutate({ skill: 'go', rating: 4 });

    await waitFor(() => expect(result.current.create.isSuccess).toBe(true));
    expect(result.current.create.data?.skill).toBe('go');
    expect(posted).toHaveBeenCalledWith({ skill: 'go', rating: 4 });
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
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    result.current.remove.mutate(mockSubscription.id);

    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    expect(deleted).toHaveBeenCalledWith(expect.objectContaining({ id: mockSubscription.id }));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  });
});
