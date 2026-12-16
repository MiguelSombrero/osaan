'use client';

import { useId } from 'react';
import Link from 'next/link';
import { Trans, useTranslation } from 'react-i18next';
import type { CompetenceProfile } from '@/api/generated/competences/competences.schemas';
import { bestFirst } from '@/components/competences/competence-profile-panel';
import { Icon } from '@/components/layout/icon';
import { RatingBar } from '@/components/ui/rating-bar';
import { buttonClasses } from '@/components/ui/button';
import { isCompetence } from '@/types/api';

interface SkillsCardProps {
  profile: CompetenceProfile | undefined;
  isLoading: boolean;
  failed: boolean;
}

/** The user's own competences, best first and read-only: My skills edits them */
export function SkillsCard({ profile, isLoading, failed }: SkillsCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const competences = bestFirst((profile?.competences ?? []).filter(isCompetence));

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card bg-surface p-5 shadow-card md:col-start-2 md:row-start-1 md:p-6">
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

      {!isLoading && !failed && competences.length === 0 && (
        <div className="grid gap-2">
          <p className="font-medium">{t('profileEmpty')}</p>
          <p>{t('profileEmptyHint')}</p>
          <p className="mt-2">
            <Link href="/competences" className={buttonClasses('primary', 'lg')}>{t('chooseSkills')}</Link>
          </p>
        </div>
      )}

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
          <p className="text-sm text-muted">
            <Trans
              i18nKey="profileSkillsNote"
              components={{ page: <Link href="/competences" className="font-medium text-action underline underline-offset-4" /> }}
            />
          </p>
        </>
      )}
    </section>
  );
}
