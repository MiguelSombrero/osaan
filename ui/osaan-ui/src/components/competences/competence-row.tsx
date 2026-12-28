'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RatingSegment } from '@/components/ui/rating-bar';
import { Spinner } from '@/components/ui/spinner';
import { apiErrorMessage } from '@/lib/api-error-message';
import { useDeleteCompetence, useUpdateCompetenceRating } from '@/hooks/use-competences';
import type { ProfileSkill } from '@/api/generated/competences/competences.schemas';
import { type Competence } from '@/types/api';
import type { Rating } from '@/types/rating';

type PanelCompetence = Competence & Partial<Pick<ProfileSkill, 'approved'>>;

interface CompetenceRowProps {
  competence: PanelCompetence;
  onDelete: (id: string) => void;
  onUpdateRating: (byPointer: boolean) => void;
  onRatingUpdated?: (skillName: string, rating: Rating) => void;
  onDeleted?: (skillName: string) => void;
}

export function CompetenceRow({ competence, onDelete, onUpdateRating, onRatingUpdated, onDeleted }: CompetenceRowProps) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState<'no' | 'asking' | 'cancelled'>('no');
  // The level under the pointer, shown before it is chosen. Keyboard focus shows nothing: a
  // level painted as chosen while tabbing past reads as saved
  const [previewedRating, setPreviewedRating] = useState<Rating | null>(null);

  const deletion = useDeleteCompetence();
  const update = useUpdateCompetenceRating();
  const isPending = deletion.isPending || update.isPending;
  const error = deletion.error ?? update.error;
  const failure = error && (
    <p role="alert" className="w-full text-sm text-error">{apiErrorMessage(error, t)}</p>
  );
  const { id, skillName } = competence;

  const currentRating = competence.rating as Rating;
  const displayRating = previewedRating ?? currentRating;

  if (confirmDelete === 'asking') {
    return (
      <li className="flex flex-wrap items-center justify-between px-4 py-3 gap-4 bg-error-soft border-l-2 border-error">
        <span className="text-sm font-medium text-foreground font-sans truncate min-w-0">
          {competence.skillName}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          {/* The button that asked is gone, so focus would fall to the page. Cancel is the safe one */}
          <button
            type="button"
            autoFocus
            onClick={() => setConfirmDelete('cancelled')}
            className="text-xs text-muted hover:text-foreground font-sans transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isPending) return;
              update.reset();
              onDelete(id);
              deletion.mutate({ id }, { onSuccess: () => onDeleted?.(skillName) });
            }}
            // Not `disabled`, which would drop keyboard focus while the row is removed
            aria-disabled={isPending}
            className="text-xs font-semibold text-error hover:underline font-sans aria-disabled:opacity-50 flex items-center gap-1"
          >
            {isPending ? (
              <Spinner size="sm" />
            ) : null}
            {t('remove')}
          </button>
        </div>
        {failure}
      </li>
    );
  }

  return (
    <li
      className="group flex flex-wrap items-center justify-between px-4 py-3 gap-3 transition-colors hover:bg-tint"
      onMouseLeave={() => setPreviewedRating(null)}
    >
      <div className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground font-sans leading-tight truncate">
          {competence.skillName}
        </span>
        {competence.approved === false && (
          <span className="block text-xs text-brand font-sans">{t('skillWaiting')}</span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="flex flex-col items-end">
          <div
            className="flex items-center"
            role="group"
            aria-label={t('updateRating', { name: skillName })}
            onMouseLeave={() => setPreviewedRating(null)}
          >
            {([1, 2, 3, 4, 5] as Rating[]).map((level) => (
              <button
                key={level}
                type="button"
                // Not `disabled`, which would drop keyboard focus while the rating is saved
                aria-disabled={isPending}
                aria-pressed={currentRating === level}
                aria-label={`${t(`rating${level}`, { defaultValue: String(level) })}`}
                onClick={(e) => {
                  // A click made with Enter or Space has no click count
                  if (isPending) return;
                  deletion.reset();
                  onUpdateRating(e.detail > 0);
                  update.mutate({ id, data: { rating: level } }, { onSuccess: () => onRatingUpdated?.(skillName, level) });
                }}
                onMouseEnter={() => setPreviewedRating(level)}
                className="flex size-6 items-center justify-center rounded-md aria-disabled:cursor-default"
              >
                <RatingSegment level={level} rating={displayRating} className="w-5" />
              </button>
            ))}
          </div>
          <span className="pr-1.5 text-xs text-muted font-sans">
            {t(`rating${displayRating}`, { defaultValue: String(displayRating) })}
          </span>
        </div>

        {/* Shows on keyboard focus and on touch screens too, not only on row hover */}
        <button
          // Its own node, so that autoFocus applies when a removal is cancelled
          key="remove"
          type="button"
          data-remove
          autoFocus={confirmDelete === 'cancelled'}
          onClick={() => setConfirmDelete('asking')}
          disabled={isPending}
          className="flex size-7 items-center justify-center rounded-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 text-muted hover:text-error disabled:cursor-default"
          aria-label={t('removeNamed', { name: skillName })}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
            <path d="M9 6V4h6v2" />
          </svg>
        </button>
      </div>
      {failure}
    </li>
  );
}
