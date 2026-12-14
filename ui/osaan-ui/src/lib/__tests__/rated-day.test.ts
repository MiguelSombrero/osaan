import { describe, expect, it } from 'vitest';
import { createI18n } from '@/i18n';
import { ratedDay } from '@/lib/rated-day';

const t = createI18n('fi').t;

describe('ratedDay', () => {
  // Local times: the day is the reader's own
  it.each([
    ['earlier the same day', new Date(2026, 0, 5, 0, 10), 'Tänään'],
    ['late the day before, under 24 hours ago', new Date(2026, 0, 4, 23, 50), 'Eilen'],
    ['two days before', new Date(2026, 0, 3, 12, 0), '3.1.'],
  ])('tells %s', (_name, ratedAt, expected) => {
    expect(ratedDay(ratedAt, new Date(2026, 0, 5, 9, 0), 'fi', t)).toBe(expected);
  });
});
