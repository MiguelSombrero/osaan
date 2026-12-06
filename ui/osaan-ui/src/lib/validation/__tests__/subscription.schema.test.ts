import { describe, it, expect } from 'vitest';
import { subscriptionDraftSchema } from '../schemas/subscription.schema';

const SKILL_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';

describe('subscriptionDraftSchema', () => {
  it('accepts a catalog skill id and a rating', () => {
    expect(subscriptionDraftSchema.safeParse({ skillId: SKILL_ID, rating: 3 }).success).toBe(true);
  });

  it('rejects a skill that is not an id, such as a name typed by hand', () => {
    expect(subscriptionDraftSchema.safeParse({ skillId: 'Rust', rating: 3 }).success).toBe(false);
  });

  it('rejects an out-of-range rating', () => {
    expect(subscriptionDraftSchema.safeParse({ skillId: SKILL_ID, rating: 7 }).success).toBe(false);
  });

  it('requires a rating, which the service itself leaves optional', () => {
    expect(subscriptionDraftSchema.safeParse({ skillId: SKILL_ID }).success).toBe(false);
  });
});
