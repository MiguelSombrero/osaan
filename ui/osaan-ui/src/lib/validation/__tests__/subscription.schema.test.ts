import { describe, it, expect } from 'vitest';
import { subscriptionDraftSchema } from '../schemas/subscription.schema';

const SKILL_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
const OTHER_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3';
const draft = (...conditions: object[]) => ({ conditions });

describe('subscriptionDraftSchema', () => {
  it('accepts catalog skill ids with a rating each', () => {
    expect(
      subscriptionDraftSchema.safeParse(
        draft({ skillId: SKILL_ID, minRating: 3 }, { skillId: OTHER_ID, minRating: 5 })
      ).success
    ).toBe(true);
  });

  it('rejects a skill that is not an id, such as a name typed by hand', () => {
    expect(subscriptionDraftSchema.safeParse(draft({ skillId: 'Rust', minRating: 3 })).success).toBe(false);
  });

  it('rejects an out-of-range rating', () => {
    expect(subscriptionDraftSchema.safeParse(draft({ skillId: SKILL_ID, minRating: 7 })).success).toBe(false);
  });

  it('requires a rating in every condition, which the service itself leaves optional', () => {
    expect(subscriptionDraftSchema.safeParse(draft({ skillId: SKILL_ID })).success).toBe(false);
  });

  it('takes one to five conditions', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ skillId: `dddddddd-dddd-4ddd-8ddd-ddddddddddd${i}`, minRating: 3 }));

    expect(subscriptionDraftSchema.safeParse(draft()).success).toBe(false);
    expect(subscriptionDraftSchema.safeParse(draft(...five)).success).toBe(true);
    expect(subscriptionDraftSchema.safeParse(draft(...five, { skillId: SKILL_ID, minRating: 3 })).success).toBe(false);
  });
});
