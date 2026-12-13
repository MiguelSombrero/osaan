import type { TFunction } from 'i18next';

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** The day something was rated, as it is told: today, yesterday, else day and month */
export function ratedDay(ratedAt: Date, now: Date, language: string, t: TFunction): string {
  // Rounded: a day on which the clocks change is not 24 hours
  const days = Math.round((startOfDay(now) - startOfDay(ratedAt)) / 86_400_000);
  if (days <= 0) return t('today');
  if (days === 1) return t('yesterday');
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'numeric' }).format(ratedAt);
}
