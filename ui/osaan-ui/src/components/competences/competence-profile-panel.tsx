'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RatingSegment } from '@/components/ui/rating-bar';
import { Spinner } from '@/components/ui/spinner';
import { apiErrorMessage } from '@/lib/api-error-message';
import { useDeleteCompetence, useUpdateCompetenceRating } from '@/hooks/use-competences';
import type { CompetenceProfile } from '@/api/generated/competences/competences.schemas';
import { isCompetence, type Competence } from '@/types/api';
import type { Rating } from '@/types/rating';

interface CompetenceProfilePanelProps {
  profile: CompetenceProfile | undefined;
  isLoading: boolean;
  error: Error | null;
  onRatingUpdated?: (skillName: string, rating: Rating) => void;
  /** False where the surrounding dialog already carries the title */
  heading?: boolean;
}

function bestFirst(competences: Competence[]): Competence[] {
  return [...competences].sort((a, b) => b.rating - a.rating || a.skillName.localeCompare(b.skillName, 'fi'));
}

interface CompetenceRowProps {
  competence: Competence;
  onDelete: (id: string) => void;
  onUpdateRating: (id: string, rating: Rating, skillName: string) => void;
  isPending: boolean;
}

function CompetenceRow({ competence, onDelete, onUpdateRating, isPending }: CompetenceRowProps) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The level under the pointer or keyboard focus, shown before it is chosen
  const [previewedRating, setPreviewedRating] = useState<Rating | null>(null);

  const currentRating = competence.rating as Rating;
  const displayRating = previewedRating ?? currentRating;

  if (confirmDelete) {
    return (
      <li className="flex items-center justify-between px-4 py-3 gap-4 bg-error-soft border-l-2 border-error">
        <span className="text-sm font-medium text-foreground font-sans truncate min-w-0">
          {competence.skillName}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          {/* The button that asked is gone, so focus would fall to the page. Cancel is the safe one */}
          <button
            type="button"
            autoFocus
            onClick={() => setConfirmDelete(false)}
            className="text-xs text-muted hover:text-foreground font-sans transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => onDelete(competence.id)}
            disabled={isPending}
            className="text-xs font-semibold text-error hover:underline font-sans disabled:opacity-50 flex items-center gap-1"
          >
            {isPending ? (
              <Spinner size="sm" />
            ) : null}
            {t('remove')}
          </button>
        </div>
      </li>
    );
  }

  return (
    <li
      className="group flex items-center justify-between px-4 py-3 gap-3 transition-colors hover:bg-tint"
      onMouseLeave={() => setPreviewedRating(null)}
    >
      <span className="text-sm font-medium text-foreground font-sans leading-tight min-w-0 truncate">
        {competence.skillName}
      </span>

      <div className="flex items-center gap-2 shrink-0">
        <div className="flex flex-col items-end">
          <div
            className="flex items-center"
            role="group"
            aria-label={t('updateRating', { defaultValue: 'Update rating' })}
            onMouseLeave={() => setPreviewedRating(null)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setPreviewedRating(null);
            }}
          >
            {([1, 2, 3, 4, 5] as Rating[]).map((level) => (
              <button
                key={level}
                type="button"
                // Not `disabled`, which would drop keyboard focus while the rating is saved
                aria-disabled={isPending}
                aria-label={`${t(`rating${level}`, { defaultValue: String(level) })}`}
                onClick={() => {
                  if (!isPending) onUpdateRating(competence.id, level, competence.skillName);
                }}
                onMouseEnter={() => setPreviewedRating(level)}
                // A click focuses too, and would keep showing the level after a failed save
                onFocus={(e) => {
                  if (e.target.matches(':focus-visible')) setPreviewedRating(level);
                }}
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
          type="button"
          onClick={() => setConfirmDelete(true)}
          disabled={isPending}
          className="flex size-7 items-center justify-center rounded-md opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 text-muted hover:text-error disabled:cursor-default"
          aria-label={t('removeSkill', { defaultValue: 'Remove skill' })}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
            <path d="M9 6V4h6v2" />
          </svg>
        </button>
      </div>
    </li>
  );
}

function CompetenceProfilePanel({
  profile,
  isLoading,
  error,
  onRatingUpdated,
  heading = true,
}: CompetenceProfilePanelProps) {
  const { t } = useTranslation();
  const sorted = bestFirst((profile?.competences ?? []).filter(isCompetence));
  const hasSkills = sorted.length > 0;

  // A re-rated row moves to its new place only once the pointer and focus are off the list:
  // moving at once would put another skill under the pointer, and the next click would rate it
  const [heldOrder, setHeldOrder] = useState<string[] | null>(null);
  const place = (id: string) => {
    const index = heldOrder?.indexOf(id) ?? -1;
    return index < 0 ? sorted.length : index;
  };
  const competences = heldOrder ? [...sorted].sort((a, b) => place(a.id) - place(b.id)) : sorted;

  const deleteMutation = useDeleteCompetence();
  const updateRatingMutation = useUpdateCompetenceRating();

  // The latest failed change, whichever it was: a new attempt clears the other one's error
  const changeError = deleteMutation.error ?? updateRatingMutation.error;

  const handleDelete = (competenceId: string) => {
    updateRatingMutation.reset();
    deleteMutation.mutate({ id: competenceId });
  };

  const handleUpdateRating = (competenceId: string, rating: Rating, skillName: string) => {
    deleteMutation.reset();
    setHeldOrder(competences.map((competence) => competence.id));
    updateRatingMutation.mutate(
      { id: competenceId, data: { rating } },
      { onSuccess: () => onRatingUpdated?.(skillName, rating) }
    );
  };

  return (
    <section aria-label={t('yourCompetences')}>
      {heading && (
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold leading-tight">{t('yourCompetences')}</h2>
            {hasSkills && (
              <span className="inline-flex items-center justify-center h-5 min-w-[1.25rem] px-1.5 rounded-full bg-brand-soft text-brand text-xs font-sans font-semibold tabular-nums">
                {competences.length}
              </span>
            )}
          </div>
          {hasSkills && <p className="text-xs text-muted font-sans">{t('profileLastSaved')}</p>}
        </div>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 px-4 py-4">
          <Spinner size="sm" />
          <span className="text-sm text-muted font-sans">{t('loading')}</span>
        </div>
      )}

      {error && !isLoading && (
        <div role="alert" className="px-4 py-4">
          <p className="text-sm text-muted font-sans">{t('profileLoadError')}</p>
          <p className="text-sm text-muted font-sans">{apiErrorMessage(error, t)}</p>
        </div>
      )}

      {!isLoading && !error && !hasSkills && (
        <div className="px-4 py-5 flex items-start gap-3">
          <span className="mt-0.5 text-control shrink-0" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
          </span>
          <div>
            <p className="text-sm font-medium text-foreground font-sans">{t('profileEmpty')}</p>
            <p className="text-xs text-muted font-sans mt-0.5">{t('profileEmptyHint')}</p>
          </div>
        </div>
      )}

      {!isLoading && !error && hasSkills && (
        <ul
          className="divide-y divide-line border-y border-line"
          role="list"
          onMouseLeave={() => setHeldOrder(null)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(':hover')) {
              setHeldOrder(null);
            }
          }}
        >
          {competences.map((competence) => (
            <CompetenceRow
              key={competence.id}
              competence={competence}
              onDelete={handleDelete}
              onUpdateRating={handleUpdateRating}
              isPending={
                (deleteMutation.isPending && deleteMutation.variables?.id === competence.id) ||
                (updateRatingMutation.isPending && updateRatingMutation.variables?.id === competence.id)
              }
            />
          ))}
        </ul>
      )}

      {changeError && (
        <p role="alert" className="px-4 py-3 text-sm text-error font-sans border-b border-line">
          {apiErrorMessage(changeError, t)}
        </p>
      )}
    </section>
  );
}

export { CompetenceProfilePanel };
