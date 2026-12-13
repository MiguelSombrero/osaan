'use client';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { Rating } from '@/types/rating';

const LEVELS = [1, 2, 3, 4, 5] as Rating[];

/** One of the five segments: filled in the colour of the rating shown, else an outline */
function RatingSegment({ level, rating, className }: { level: number; rating: number; className?: string }) {
  const color = `var(--rating-${rating})`;
  return (
    <span
      className={cn('block h-3.5 w-2.5 rounded-[3px] border-[1.5px] border-rating-empty', className)}
      style={level <= rating ? { backgroundColor: color, borderColor: color } : undefined}
    />
  );
}

/** A rating as filled segments out of five, so it is told by their number, not only by colour */
function RatingBar({ rating, className }: { rating: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={`${rating}/5 ${t(`rating${rating}`, { defaultValue: String(rating) })}`}
      className={cn('inline-flex shrink-0 gap-0.5', className)}
    >
      {LEVELS.map((level) => (
        <RatingSegment key={level} level={level} rating={rating} />
      ))}
    </span>
  );
}

export { RatingBar, RatingSegment };
