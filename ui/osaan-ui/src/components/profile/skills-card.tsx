'use client';

import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { bestFirst } from '@/components/competences/competence-profile-panel';
import { Icon } from '@/components/layout/icon';
import { HistoryRow } from '@/components/profile/skill-history';
import { RatingBar } from '@/components/ui/rating-bar';
import { cn } from '@/lib/cn';
import type { Competence, RatingEntry } from '@/types/api';

/** How the ratings have changed, for those who may see it: the user and managers */
export interface SkillHistory {
  /** Each competence's entries, oldest first; none until read */
  entries?: Map<string, RatingEntry[]>;
  failed: boolean;
  onRetry: () => void;
  /** Who sees the history */
  note: string;
}

interface SkillsCardProps {
  competences: Competence[];
  isLoading?: boolean;
  failed?: boolean;
  /** What to say, and offer, when there are no competences */
  empty: ReactNode;
  /** A note under the list */
  note?: ReactNode;
  /** Left out for everyone else, so the card gives no hint of it */
  history?: SkillHistory;
  className?: string;
}

/** Competences, best first and read-only */
export function SkillsCard({ competences: saved, isLoading = false, failed = false, empty, note, history, className }: SkillsCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const competences = bestFirst(saved);

  return (
    <section aria-labelledby={headingId} className={cn('@container flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card md:p-6', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-2xl">{t('skills')}</h2>
        <span className="flex items-center gap-1.5 text-sm text-muted">
          <Icon name="eye" className="h-4 w-4" />
          {t('profileVisibleToAll')}
        </span>
      </div>

      {/* Both are there before their text, so that a screen reader announces it */}
      <p role="status" className="text-muted empty:hidden">{isLoading ? t('loading') : null}</p>
      <p role="alert" className="text-error empty:hidden">{failed ? t('profileLoadError') : null}</p>

      {!isLoading && !failed && competences.length === 0 && empty}

      {competences.length > 0 && (
        <>
          {history && (
            <>
              <p role="status" className="sr-only">{!history.entries && !history.failed ? t('history.loading') : ''}</p>
              {/* One line either way, so a failure moves nothing */}
              <p className="text-sm text-muted">
                <span role="alert" className="text-error">{history.failed ? t('history.loadError') : ''}</span>{' '}
                {history.failed ? (
                  <button type="button" className="font-medium text-action underline underline-offset-4" onClick={history.onRetry}>
                    {t('retryAction')}
                  </button>
                ) : history.note}
              </p>
            </>
          )}
          <ul>
            {competences.map((competence) => {
              const rating = (
                <span className="flex min-w-0 flex-wrap items-center justify-end gap-x-2.5 text-sm text-muted @2xl:justify-start">
                  <RatingBar rating={competence.rating} />
                  <span aria-hidden="true">{t(`rating${competence.rating}`)}</span>
                </span>
              );
              return (
                <li key={competence.id} className="border-b border-line">
                  {history ? (
                    <HistoryRow name={competence.skillName} rating={rating} entries={history.entries?.get(competence.id)} />
                  ) : (
                    <div className="-mx-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-field px-2 py-1 hover:bg-tint">
                      <span>{competence.skillName}</span>
                      {rating}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {note}
        </>
      )}
    </section>
  );
}
