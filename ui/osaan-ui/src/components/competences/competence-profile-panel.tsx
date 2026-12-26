'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CompetenceRow } from './competence-row';
import { Spinner } from '@/components/ui/spinner';
import { apiErrorMessage } from '@/lib/api-error-message';
import type { CompetenceProfile } from '@/api/generated/competences/competences.schemas';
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

  const handleDelete = (id: string) => {
    removed.current = { id, at: competences.findIndex((competence) => competence.id === id) };
  };

  const handleUpdateRating = (byPointer: boolean) => {
    followFocus.current = !byPointer;
    setHeldOrder(byPointer ? competences.map((competence) => competence.id) : null);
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
              onRatingUpdated={onRatingUpdated}
              onDeleted={onDeleted}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

export { CompetenceProfilePanel };
