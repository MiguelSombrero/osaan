import { CreateSubscriptionBody } from '@/api/generated/zod/subscriptions';
import { ratingSchema } from './rating.schema';

/**
 * POST /api/subscriptions: a skill chosen from the catalog, by its id.
 * The service accepts a missing rating; the route needs one.
 */
export const subscriptionDraftSchema = CreateSubscriptionBody.extend({
  rating: ratingSchema,
});
