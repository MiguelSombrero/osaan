import { describe, it, expect } from 'vitest';
import {
  employeeSearchParamsSchema,
  employeeSearchQuerySchema,
} from '../schemas/manager.schema';

describe('employeeSearchParamsSchema', () => {
  it('accepts valid params', () => {
    expect(
      employeeSearchParamsSchema.safeParse({ skillName: 'Rust', minRating: 3 }).success
    ).toBe(true);
  });

  it('rejects a blank skillName', () => {
    expect(
      employeeSearchParamsSchema.safeParse({ skillName: '', minRating: 3 }).success
    ).toBe(false);
  });

  it('rejects an out-of-range minRating', () => {
    expect(
      employeeSearchParamsSchema.safeParse({ skillName: 'Rust', minRating: 6 }).success
    ).toBe(false);
  });

  it('rejects a missing minRating', () => {
    expect(employeeSearchParamsSchema.safeParse({ skillName: 'Rust' }).success).toBe(false);
  });
});

describe('employeeSearchQuerySchema', () => {
  it('coerces minRating from a query string', () => {
    const result = employeeSearchQuerySchema.safeParse({ skillName: 'Rust', minRating: '3' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.minRating).toBe(3);
    }
  });

  it('rejects an out-of-range minRating string', () => {
    expect(
      employeeSearchQuerySchema.safeParse({ skillName: 'Rust', minRating: '6' }).success
    ).toBe(false);
  });

  it('rejects a missing skillName', () => {
    expect(employeeSearchQuerySchema.safeParse({ minRating: '3' }).success).toBe(false);
  });

  it('rejects an empty skillName', () => {
    expect(employeeSearchQuerySchema.safeParse({ skillName: '', minRating: '3' }).success).toBe(false);
  });
});
