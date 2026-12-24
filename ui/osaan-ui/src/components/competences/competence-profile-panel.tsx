'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RatingSegment } from '@/components/ui/rating-bar';
import { Spinner } from '@/components/ui/spinner';
import { apiErrorMessage } from '@/lib/api-error-message';
import { useDeleteCompetence, useUpdateCompetenceRating } from '@/hooks/use-competences';
import type { CompetenceProfile, OwnCompetence } from '@/api/generated/competences/competences.schemas';
import { isCompetence, type Competence } from '@/types/api';
import type { Rating } from '@/types/rating';

interface CompetenceProfilePanelProps {
  profile: CompetenceProfile | undefined;
  isLoading: boolean;
  error: Error | null;
  onRatingUpdated?: (skillName: string, rating: Rating) => void;
  onDeleted?: (skillName: string) => void;
  /** False where the surrounding dialog already carries the title */
  heading?: boolean;
}

export function bestFirst<T extends Competence>(competences: T[]): T[] {
  return competences.toSorted((a, b) => b.rating - a.rating || a.skillName.localeCompare(b.skillName, 'fi'));
}

type PanelCompetence = Competence & Pick<OwnCompetence, 'approved'>;

interface CompetenceRowProps {
  competence: PanelCompetence;
  onDelete: (id: string, skillName: string) => void;
  onUpdateRating: (id: string, rating: Rating, skillName: string, byPointer: boolean) => void;
  isPending: boolean;
}

function CompetenceRow({ competence, onDelete, onUpdateRating, isPending }: CompetenceRowProps) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState<'no' | 'asking' | 'cancelled'>('no');
  // The level under the pointer, shown before it is chosen. Keyboard focus shows nothing: a
  // level painted as chosen while tabbing past reads as saved
  const [previewedRating, setPreviewedRating] = useState<Rating | null>(null);

  const currentRating = competence.rating as Rating;
  const displayRating = previewedRating ?? currentRating;

  if (confirmDelete === 'asking') {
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
            onClick={() => setConfirmDelete('cancelled')}
            className="text-xs text-muted hover:text-foreground font-sans transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPending) onDelete(competence.id, competence.skillName);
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
      </li>
    );
  }

  return (
    <li
      className="group flex items-center justify-between px-4 py-3 gap-3 transition-colors hover:bg-tint"
      onMouseLeave={() => setPreviewedRating(null)}
    >
      <div className="min-w-0">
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
            aria-label={t('updateRating', { defaultValue: 'Update rating' })}
            onMouseLeave={() => setPreviewedRating(null)}
          >
            {([1, 2, 3, 4, 5] as Rating[]).map((level) => (
              <button
                key={level}
                type="button"
                // Not `disabled`, which would drop keyboard focus while the rating is saved
                aria-disabled={isPending}
                aria-label={`${t(`rating${level}`, { defaultValue: String(level) })}`}
                onClick={(e) => {
                  // A click made with Enter or Space has no click count
                  if (!isPending) onUpdateRating(competence.id, level, competence.skillName, e.detail > 0);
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
  onDeleted,
  heading = true,
}: CompetenceProfilePanelProps) {
  const { t } = useTranslation();
  const sorted = bestFirst((profile?.competences ?? []).filter(isCompetence));
  const hasSkills = sorted.length > 0;

  // A row re-rated with the pointer moves to its new place only once the pointer leaves the list:
  // moving at once would put another skill under it, and the next click would rate that one
  const [heldOrder, setHeldOrder] = useState<string[] | null>(null);
  const place = (id: string) => {
    const index = heldOrder?.indexOf(id) ?? -1;
    return index < 0 ? sorted.length : index;
  };
  const competences = heldOrder ? sorted.toSorted((a, b) => place(a.id) - place(b.id)) : sorted;

  // From the keyboard the row moves at once, maybe out of sight, taking focus with it
  const listRef = useRef<HTMLUListElement>(null);
  const followFocus = useRef(false);
  const order = competences.map((competence) => competence.id).join();
  useEffect(() => {
    const focused = document.activeElement;
    if (followFocus.current && listRef.current?.contains(focused)) focused?.scrollIntoView({ block: 'nearest' });
  }, [order]);

  // The removed row takes the focused button with it: focus goes to the row now in its place
  const removed = useRef<{ id: string; at: number } | null>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const gone = removed.current;
    if (!gone || order.split(',').includes(gone.id)) return;
    removed.current = null;
    // Not if the user has moved elsewhere while the row was being removed
    if (document.activeElement !== document.body) return;
    const left = listRef.current?.querySelectorAll<HTMLElement>('[data-remove]');
    (left?.length ? left[Math.min(gone.at, left.length - 1)] : emptyRef.current)?.focus();
  }, [order]);

  const deleteMutation = useDeleteCompetence();
  const updateRatingMutation = useUpdateCompetenceRating();

  // The latest failed change, whichever it was: a new attempt clears the other one's error
  const changeError = deleteMutation.error ?? updateRatingMutation.error;

  const handleDelete = (competenceId: string, skillName: string) => {
    updateRatingMutation.reset();
    removed.current = { id: competenceId, at: competences.findIndex((competence) => competence.id === competenceId) };
    deleteMutation.mutate({ id: competenceId }, { onSuccess: () => onDeleted?.(skillName) });
  };

  const handleUpdateRating = (competenceId: string, rating: Rating, skillName: string, byPointer: boolean) => {
    deleteMutation.reset();
    followFocus.current = !byPointer;
    setHeldOrder(byPointer ? competences.map((competence) => competence.id) : null);
    updateRatingMutation.mutate(
      { id: competenceId, data: { rating } },
      { onSuccess: () => onRatingUpdated?.(skillName, rating) }
    );
  };

  return (
    <section aria-label={t('yourCompetences')}>
      {heading && (
        <div className="flex items-center gap-2 px-4 pt-5 pb-3">
          <h2 className="font-display text-lg font-semibold leading-tight">{t('yourCompetences')}</h2>
          {hasSkills && (
            <span className="inline-flex items-center justify-center h-5 min-w-[1.25rem] px-1.5 rounded-full bg-brand-soft text-brand text-xs font-sans font-semibold tabular-nums">
              {competences.length}
            </span>
          )}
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
        <div ref={emptyRef} tabIndex={-1} className="px-4 py-5 flex items-start gap-3">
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
          ref={listRef}
          className="divide-y divide-line border-y border-line"
          role="list"
          onMouseLeave={() => setHeldOrder(null)}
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
