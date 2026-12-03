import { describe, it, expect } from 'vitest';
import {
  skillNameSchema,
  getSkillsRequestSchema,
  SKILL_NAME_MAX_LENGTH,
} from '../schemas/skill.schema';

describe('skillNameSchema', () => {
  it('accepts a normal name', () => {
    expect(skillNameSchema.safeParse('Kubernetes').success).toBe(true);
  });

  it('rejects an empty string', () => {
    const result = skillNameSchema.safeParse('');
    expect(result.success).toBe(false);
  });

  it('rejects a whitespace-only string', () => {
    expect(skillNameSchema.safeParse('   ').success).toBe(false);
  });

  it(`accepts exactly ${SKILL_NAME_MAX_LENGTH} characters`, () => {
    expect(skillNameSchema.safeParse('a'.repeat(SKILL_NAME_MAX_LENGTH)).success).toBe(true);
  });

  it(`rejects ${SKILL_NAME_MAX_LENGTH + 1} characters`, () => {
    expect(skillNameSchema.safeParse('a'.repeat(SKILL_NAME_MAX_LENGTH + 1)).success).toBe(false);
  });
});

describe('getSkillsRequestSchema', () => {
  it('accepts an empty query string object and adds no defaults to forward', () => {
    const result = getSkillsRequestSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({});
    }
  });

  it('coerces page and size from strings', () => {
    const result = getSkillsRequestSchema.safeParse({ page: '2', size: '10' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(2);
      expect(result.data.size).toBe(10);
    }
  });

  it('rejects a negative page', () => {
    expect(getSkillsRequestSchema.safeParse({ page: '-1' }).success).toBe(false);
  });

  it('rejects a non-numeric size', () => {
    expect(getSkillsRequestSchema.safeParse({ size: 'abc' }).success).toBe(false);
  });

  it('rejects a size over 100 and below 1', () => {
    expect(getSkillsRequestSchema.safeParse({ size: '101' }).success).toBe(false);
    expect(getSkillsRequestSchema.safeParse({ size: '0' }).success).toBe(false);
  });

  it('trims the query and rejects a blank or too long one', () => {
    const trimmed = getSkillsRequestSchema.safeParse({ query: '  Rust ' });
    expect(trimmed.success && trimmed.data.query).toBe('Rust');
    expect(getSkillsRequestSchema.safeParse({ query: '   ' }).success).toBe(false);
    expect(
      getSkillsRequestSchema.safeParse({ query: 'a'.repeat(SKILL_NAME_MAX_LENGTH + 1) }).success
    ).toBe(false);
  });

  it('takes the sort criteria as a list and rejects a blank one', () => {
    const result = getSkillsRequestSchema.safeParse({ sort: ['name,ASC'] });
    expect(result.success && result.data.sort).toEqual(['name,ASC']);
    expect(getSkillsRequestSchema.safeParse({ sort: [''] }).success).toBe(false);
  });
});
