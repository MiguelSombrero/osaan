'use client';

import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { bestFirst } from '@/components/competences/competence-profile-panel';
import { Icon } from '@/components/layout/icon';
import { RatingBar } from '@/components/ui/rating-bar';
import { cn } from '@/lib/cn';
import type { Competence } from '@/types/api';

interface SkillsCardProps {
  competences: Competence[];
  isLoading?: boolean;
  failed?: boolean;
  /** What to say, and offer, when there are no competences */
  empty: ReactNode;
  /** A note under the list */
  note?: ReactNode;
  className?: string;
}

/** Competences, best first and read-only */
export function SkillsCard({ competences: saved, isLoading = false, failed = false, empty, note, className }: SkillsCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const competences = bestFirst(saved);

  return (
    <section aria-labelledby={headingId} className={cn('flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card md:p-6', className)}>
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
          <ul>
            {competences.map((competence) => (
              <li key={competence.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-1">
                <span>{competence.skillName}</span>
                <span className="flex items-center gap-2.5 text-sm text-muted">
                  <RatingBar rating={competence.rating} />
                  <span aria-hidden="true">{t(`rating${competence.rating}`)}</span>
                </span>
              </li>
            ))}
          </ul>
          {note}
        </>
      )}
    </section>
  );
}
