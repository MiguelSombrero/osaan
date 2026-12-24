'use client';

import { useTranslation } from 'react-i18next';
import { RatingBar } from '@/components/ui/rating-bar';
import type { Competence } from '@/types/api';
import { SkillPlant } from './art';
import { HomeSection, LoadFailed } from './section';

const SHOWN = 5;

/** The user's best rated skills as plants, a leaf for each level */
function StrongestSkills({ competences, error, onRetry }: { competences: Competence[]; error?: string; onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  const strongest = competences
    .toSorted((a, b) => b.rating - a.rating || a.skillName.localeCompare(b.skillName, i18n.language))
    .slice(0, SHOWN);

  return (
    <HomeSection title={t('strongestSkills')}>
      {error ? (
        <LoadFailed message={error} onRetry={onRetry} />
      ) : (
        <ul className="grid gap-6 md:grid-cols-5 md:gap-4">
          {strongest.map((competence) => (
            <li key={competence.id} className="grid grid-cols-[64px_minmax(0,1fr)] items-end gap-4 md:flex md:flex-col md:items-center md:justify-end md:gap-0 md:text-center">
              <SkillPlant rating={competence.rating} className="h-28 w-full md:h-96" />
              <div className="min-w-0 wrap-anywhere md:mt-5">
                <p className="break-words font-display text-xl font-semibold text-brand">{competence.skillName}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted md:justify-center">
                  <RatingBar rating={competence.rating} />
                  {/* The bar's own name already says the level */}
                  <span aria-hidden="true">{t(`rating${competence.rating}`)}</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export { StrongestSkills };
