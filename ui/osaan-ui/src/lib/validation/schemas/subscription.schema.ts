import { z } from 'zod';
import { CreateSubscriptionBody } from '@/api/generated/zod/subscriptions';
import { ratingSchema } from './rating.schema';
import { skillNameSchema } from './skill.schema';

/**
 * The subscription form and POST /api/subscriptions. The service accepts a missing rating and any
 * non-empty skill; the form needs both, and the skill is trimmed and at most as long as a skill name.
 */
export const subscriptionDraftSchema = CreateSubscriptionBody.extend({
  skill: skillNameSchema,
  rating: ratingSchema,
});

export type SubscriptionDraftInferred = z.infer<typeof subscriptionDraftSchema>;
