'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { Rating } from '@/types/rating';

interface RatingInputProps {
  label?: string;
  value: Rating | null;
  onChange: (rating: Rating) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

function RatingInput({
  label,
  value,
  onChange,
  disabled = false,
  size = 'md',
  className,
}: RatingInputProps) {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<Rating | null>(null);

  const active = hovered ?? value;

  const ratingLabel = (r: Rating): string =>
    t(`rating${r}`, { defaultValue: String(r) });

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div
        className={cn('flex items-center', size === 'sm' ? 'gap-1' : 'gap-1.5')}
        onMouseLeave={() => setHovered(null)}
        role="group"
        aria-label={label ?? t('minimumRating', { defaultValue: 'Skill rating' })}
      >
        {([1, 2, 3, 4, 5] as Rating[]).map((level) => {
          const color = active !== null && level <= active ? `var(--rating-${active})` : undefined;
          return (
            <button
              key={level}
              type="button"
              disabled={disabled}
              aria-label={`${level} — ${ratingLabel(level)}`}
              aria-pressed={value === level}
              onClick={() => onChange(level)}
              onMouseEnter={() => setHovered(level)}
              className={cn(
                'size-8 shrink-0 rounded-[10px] border-[1.5px] text-sm font-medium font-sans',
                'transition-colors duration-100',
                color ? 'text-rating-text' : 'border-control bg-surface text-foreground'
              )}
              style={color ? { backgroundColor: color, borderColor: color } : undefined}
            >
              {level}
            </button>
          );
        })}
      </div>
      <p
        className="text-xs text-muted font-sans h-4 transition-opacity duration-100"
        suppressHydrationWarning
      >
        {active ? ratingLabel(active) : ''}
      </p>
    </div>
  );
}

export { RatingInput };
