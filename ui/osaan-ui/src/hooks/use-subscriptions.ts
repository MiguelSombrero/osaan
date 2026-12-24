'use client';

import { useQueries, useQueryClient } from '@tanstack/react-query';
import {
  getGetSubscriptionsQueryKey,
  useCreateSubscription as useGeneratedCreateSubscription,
  useDeleteSubscription as useGeneratedDeleteSubscription,
  useGetSubscriptions,
} from '@/api/generated/subscriptions/subscriptions';
import { getSearchEmployeesQueryOptions, useSearchEmployees } from '@/api/generated/competences/competences';
import type { CreateSubscriptionRequest } from '@/api/generated/subscriptions/subscriptions.schemas';
import type { Subscription } from '@/types/api';

/** The generated subscription hooks; a write refreshes the list, which the generated hooks leave to the caller. */
export function useSubscriptions(enabled = true) {
  return useGetSubscriptions({ query: { enabled } });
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

function subscriptionSearch(subscription: Subscription) {
  return { condition: subscription.conditions.map((condition) => `${condition.skillId}:${condition.minRating}`) };
}

export function useSubscriptionMatches(subscription: Subscription) {
  return useSearchEmployees(subscriptionSearch(subscription));
}

/** The counts share the employee search cache with the results. */
export function useSubscriptionMatchCounts(subscriptions: Subscription[]) {
  return useQueries({
    queries: subscriptions.map((subscription) => getSearchEmployeesQueryOptions(subscriptionSearch(subscription))),
    combine: (results) => results.map((result) => ({ count: result.data?.length, failed: result.isError })),
  });
}
