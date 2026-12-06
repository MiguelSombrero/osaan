import { z } from 'zod';
import { CreateSubscriptionBody } from '@/api/generated/zod/subscriptions';
import { ratingSchema } from './rating.schema';

/**
 * The subscription form and POST /api/subscriptions: a skill chosen from the catalog, by its id.
 * The service accepts a missing rating; the form needs one.
 */
export const subscriptionDraftSchema = CreateSubscriptionBody.extend({
  rating: ratingSchema,
});

export type SubscriptionDraftInferred = z.infer<typeof subscriptionDraftSchema>;
