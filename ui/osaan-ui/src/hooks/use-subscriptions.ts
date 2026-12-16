'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  getGetSubscriptionsQueryKey,
  useCreateSubscription as useGeneratedCreateSubscription,
  useDeleteSubscription as useGeneratedDeleteSubscription,
  useGetSubscriptions,
} from '@/api/generated/subscriptions/subscriptions';
import type { CreateSubscriptionRequest } from '@/api/generated/subscriptions/subscriptions.schemas';

/** The generated subscription hooks; a write refreshes the list, which the generated hooks leave to the caller. */
export function useSubscriptions() {
  return useGetSubscriptions();
}

function useInvalidateSubscriptions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getGetSubscriptionsQueryKey() });
}

export function useCreateSubscription() {
  const mutation = useGeneratedCreateSubscription({ mutation: { onSuccess: useInvalidateSubscriptions() } });
  return {
    ...mutation,
    mutate: (draft: CreateSubscriptionRequest, options?: Parameters<typeof mutation.mutate>[1]) =>
      mutation.mutate({ data: draft }, options),
    mutateAsync: (draft: CreateSubscriptionRequest) => mutation.mutateAsync({ data: draft }),
  };
}

export function useDeleteSubscription() {
  const mutation = useGeneratedDeleteSubscription({ mutation: { onSuccess: useInvalidateSubscriptions() } });
  return {
    ...mutation,
    mutate: (id: string, options?: Parameters<typeof mutation.mutate>[1]) => mutation.mutate({ id }, options),
    mutateAsync: (id: string) => mutation.mutateAsync({ id }),
  };
}
