'use client';

import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { Skill } from '@/types/api';
import type { Rating } from '@/types/rating';
import { RatingControl } from './rating-control';

interface SkillCardProps {
  skill: Skill;
  selected: boolean;
  rating: Rating | null;
  onToggle: (skill: Skill) => void;
  onRate: (skillId: string, rating: Rating) => void;
}

function SkillCard({ skill, selected, rating, onToggle, onRate }: SkillCardProps) {
  const { t } = useTranslation();
  const nameId = useId();

  return (
    <div
      className={cn(
        'relative bg-white rounded-md border transition-all duration-150 p-4',
        'group',
        selected
          ? 'border-saffron-600 border-2 bg-saffron-50 shadow-none'
          : 'border-stone-200 hover:border-stone-300'
      )}
      role="group"
      aria-labelledby={nameId}
    >
      {/* The checkbox is the name. Until it is checked it also covers the card, so a click
          anywhere selects; the other controls are beside it, never inside it. */}
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        onClick={() => onToggle(skill)}
        className={cn(
          'block w-full text-left font-sans font-medium text-sm leading-snug',
          selected ? 'text-stone-950 pr-5' : 'text-stone-800 after:absolute after:inset-0'
        )}
      >
        <span id={nameId}>{skill.name}</span>
      </button>

      {/* Remove button — only when selected */}
      {selected && (
        <button
          type="button"
          onClick={() => onToggle(skill)}
          className="absolute top-3 right-3 text-stone-400 hover:text-stone-700 transition-colors"
          aria-label={t('removeNamed', { name: skill.name })}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}

      {/* Hint — only when not selected, on hover or keyboard focus */}
      {!selected && (
        <p className="mt-1 text-xs text-stone-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 font-sans" suppressHydrationWarning>
          {t('clickToSelect')}
        </p>
      )}

      {/* Rating — slides in when selected; inert while closed, so focus cannot reach it */}
      <div
        className={cn(
          'expandable',
          selected ? 'expandable-open mt-3' : 'expandable-closed'
        )}
        inert={!selected}
      >
        <RatingControl
          value={rating}
          onChange={(r) => onRate(skill.id, r)}
          size="sm"
        />
      </div>
    </div>
  );
}

export { SkillCard };
export type { SkillCardProps };
