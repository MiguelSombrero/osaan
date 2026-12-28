'use client';

import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import type { Skill } from '@/types/api';
import type { Rating } from '@/types/rating';
import { RatingControl } from './rating-control';

interface SkillCardProps {
  skill: Skill;
  selected: boolean;
  rating: Rating | null;
  /** The level this skill already has in the user's own competences */
  ownedRating?: number;
  onToggle: (skill: Skill) => void;
  onRate: (skillId: string, rating: Rating) => void;
}

function SkillCard({ skill, selected, rating, ownedRating, onToggle, onRate }: SkillCardProps) {
  const { t } = useTranslation();
  const nameId = useId();
  const ownedId = useId();
  const waitingId = useId();
  const checkboxRef = useRef<HTMLButtonElement>(null);
  const owned = !selected && ownedRating !== undefined;
  // An entry cached before approval existed says nothing, and is approved
  const waiting = skill.approved === false;
  const description = [waiting && waitingId, owned && ownedId].filter(Boolean).join(' ');

  return (
    <div
      className={cn(
        'relative bg-surface rounded-card border shadow-card transition-all duration-150 p-4',
        'group',
        selected
          ? 'border-brand border-2 bg-tint'
          : 'border-line hover:border-control'
      )}
      role="group"
      aria-labelledby={nameId}
    >
      {/* The checkbox is the name. Until it is checked it also covers the card, so a click
          anywhere selects; the other controls are beside it, never inside it. */}
      <button
        ref={checkboxRef}
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-describedby={description || undefined}
        onClick={() => onToggle(skill)}
        className={cn(
          'block min-h-6 w-full text-left font-sans font-medium text-sm leading-6',
          selected ? 'text-foreground pr-5' : 'text-foreground pr-7 after:absolute after:inset-0'
        )}
      >
        <span id={nameId}>{skill.name}</span>
      </button>

      {selected && (
        <button
          type="button"
          onClick={() => {
            onToggle(skill);
            // This button goes with the selection, and the focus would go with it
            checkboxRef.current?.focus();
          }}
          className="absolute top-2.5 right-2 flex size-7 items-center justify-center rounded-full text-muted hover:text-foreground transition-colors"
          aria-label={t('removeNamed', { name: skill.name })}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}

      {!selected && (
        <span aria-hidden="true" className="absolute top-4 right-4 size-[18px] rounded border-[1.5px] border-control" />
      )}

      {waiting && (
        <p id={waitingId} className="mt-1 text-xs font-medium text-brand font-sans">
          {t('skillWaiting')}
        </p>
      )}

      {owned && (
        <p id={ownedId} className="mt-1 text-xs text-muted font-sans">
          {t('ownedSkill', { level: t(`rating${ownedRating}`) })}
        </p>
      )}

      {!selected && !owned && !waiting && (
        <p className="mt-1 text-xs text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 font-sans" suppressHydrationWarning>
          {t('clickToSelect')}
        </p>
      )}

      {/* Inert while closed, so focus cannot reach it */}
      <div
        className={cn(
          // The sideways room keeps a focus ring inside what `expandable` clips
          'expandable -mx-1 px-1',
          selected ? 'expandable-open mt-3' : 'expandable-closed'
        )}
        inert={!selected}
      >
        <RatingControl
          label={t('newSkillRating', { name: skill.name })}
          value={rating}
          onChange={(r) => onRate(skill.id, r)}
          size="sm"
        />
      </div>
    </div>
  );
}

export { SkillCard };
