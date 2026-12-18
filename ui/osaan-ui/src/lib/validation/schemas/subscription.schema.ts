import { z } from 'zod';
import {
  CreateSubscriptionBody,
  createSubscriptionBodyConditionsMax,
  createSubscriptionBodyConditionsMin,
} from '@/api/generated/zod/subscriptions';
import { ratingSchema } from './rating.schema';

/**
 * POST /api/subscriptions: one to five conditions, each a skill chosen from the catalog, by its id,
 * and a minimum rating. The service accepts a missing rating; the route needs one.
 */
export const subscriptionDraftSchema = CreateSubscriptionBody.extend({
  conditions: z
    .array(CreateSubscriptionBody.shape.conditions.element.extend({ minRating: ratingSchema }))
    .min(createSubscriptionBodyConditionsMin)
    .max(createSubscriptionBodyConditionsMax),
});
